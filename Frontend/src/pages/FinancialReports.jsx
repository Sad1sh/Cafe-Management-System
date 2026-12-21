import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { endOfMonth, format, startOfMonth } from 'date-fns'
import { jsPDF } from 'jspdf'
import { Bar, BarChart, CartesianGrid, Legend, Pie, PieChart, ResponsiveContainer, Cell, Tooltip, XAxis, YAxis } from 'recharts'
import { Download, FileText } from 'lucide-react'
import { getAdjustmentSources, getReport, listFinancialAdjustments, recordFinancialAdjustment } from '../services/cafeData.js'
import { currency, downloadCsv } from '../utils/format.js'
import { adjustmentSchema } from '../validations/schemas.js'
import { Button, ErrorBanner, Input, Modal, PageTitle, Select, Table, TextArea } from '../components/common/ui.jsx'
import { useAsyncData } from '../hooks/useAsyncData.js'
import { useAuth } from '../context/useAuth.js'

const initialReportDate = new Date()
const initialReportDay = format(initialReportDate, 'yyyy-MM-dd')
const initialReportMonth = format(initialReportDate, 'yyyy-MM')

function monthBounds(month) {
  const parsed = new Date(`${month}-01T12:00:00`)
  return { from: format(startOfMonth(parsed), 'yyyy-MM-dd'), to: format(endOfMonth(parsed), 'yyyy-MM-dd') }
}

export default function FinancialReportsPage() {
  const [mode, setMode] = useState('daily')
  const [date, setDate] = useState(initialReportDay)
  const [month, setMonth] = useState(initialReportMonth)
  const [report, setReport] = useState({ days: [], orders: [], attendance: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adjustments, setAdjustments] = useState([])
  const [revision, setRevision] = useState(0)
  const [showAdjustment, setShowAdjustment] = useState(false)
  const [notice, setNotice] = useState('')
  const { profile } = useAuth()
  const { from, to } = mode === 'daily' ? { from: date, to: date } : monthBounds(month)

  useEffect(() => {
    let active = true
    Promise.all([getReport({ from, to }), listFinancialAdjustments({ from, to })])
      .then(([result, history]) => { if (active) { setReport(result); setAdjustments(history) } })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [from, to, revision])

  const stats = useMemo(() => {
    const days = report.days
    const activeOrders = report.orders.filter((order) => order.status === 'active')
    const sales = days.reduce((sum, item) => sum + Number(item.total_sales), 0)
    const expenses = days.reduce((sum, item) => sum + Number(item.total_expenses), 0)
    return {
      sales,
      cash: days.reduce((sum, item) => sum + Number(item.cash_received), 0),
      online: days.reduce((sum, item) => sum + Number(item.online_received), 0),
      cashExpenses: days.reduce((sum, item) => sum + Number(item.cash_expenses), 0),
      onlineExpenses: days.reduce((sum, item) => sum + Number(item.online_expenses), 0),
      expenses,
      profit: sales - expenses,
      count: activeOrders.length,
      paid: activeOrders.filter((order) => order.payment_status === 'paid').length,
      partial: activeOrders.filter((order) => order.payment_status === 'partially_paid').length,
      unpaid: activeOrders.filter((order) => order.payment_status === 'unpaid').length,
      average: days.length ? sales / days.length : 0,
      opening: days[0]?.opening_cash ?? 0,
      expectedClosing: days.at(-1)?.expected_closing_cash ?? 0,
      actualClosing: days.at(-1)?.actual_closing_cash,
      cashDifference: mode === 'daily' ? days.at(-1)?.cash_difference : null,
    }
  }, [report, mode])

  const chartData = report.days.map((item) => ({ day: item.business_date.slice(5), sales: Number(item.total_sales), expenses: Number(item.total_expenses), profit: Number(item.profit) }))
  const paymentData = [{ name: 'Cash collected', value: stats.cash }, { name: 'Online collected', value: stats.online }]
  const csvRows = report.days.map((item) => ({ date: item.business_date, status: item.status, sales: item.total_sales, cash_collected: item.cash_received, online_collected: item.online_received, cash_expenses: item.cash_expenses, online_expenses: item.online_expenses, profit: item.profit, opening_cash: item.opening_cash, expected_closing_cash: item.expected_closing_cash, actual_closing_cash: item.actual_closing_cash ?? '', cash_difference: item.cash_difference ?? '' }))

  function exportPdf() {
    const pdf = new jsPDF()
    pdf.setFontSize(18)
    pdf.text(mode === 'daily' ? 'Daily cafe report' : 'Monthly cafe report', 14, 20)
    pdf.setFontSize(10)
    pdf.text(`${from} to ${to}`, 14, 28)
    const lines = [
      `Recognized sales: ${currency(stats.sales)}`, `Cash received: ${currency(stats.cash)}`, `Online received: ${currency(stats.online)}`,
      `Expenses: ${currency(stats.expenses)} (cash ${currency(stats.cashExpenses)} / online ${currency(stats.onlineExpenses)})`,
      `Profit: ${currency(stats.profit)}`, `Orders: ${stats.count} (paid ${stats.paid}, partial ${stats.partial}, unpaid ${stats.unpaid})`,
      `Average sales per recorded day: ${currency(stats.average)}`, `Opening cash: ${currency(stats.opening)}`,
      `Expected closing cash: ${currency(stats.expectedClosing)}`, `Actual closing cash: ${stats.actualClosing == null ? 'Not closed' : currency(stats.actualClosing)}`,
      `Cash difference: ${stats.cashDifference == null ? 'Not closed' : currency(stats.cashDifference)}`,
    ]
    lines.forEach((line, index) => pdf.text(line, 14, 42 + index * 8))
    pdf.save(`cafe-report-${from}-${to}.pdf`)
  }

  return <div className="space-y-6">
    <PageTitle title="Financial reports" description="Sales, collected payments, expenses, and balances are reported separately."
      actions={<>{['owner', 'manager'].includes(profile?.role) && <Button variant="secondary" disabled={!report.days.some((day) => day.status === 'closed')} onClick={() => setShowAdjustment(true)}>Record correction</Button>}<Button variant="secondary" disabled={!csvRows.length} onClick={() => downloadCsv(`cafe-report-${from}-${to}.csv`, csvRows)}><Download className="size-4" />Export CSV</Button><Button variant="secondary" disabled={!csvRows.length} onClick={exportPdf}><FileText className="size-4" />Export PDF</Button></>} />
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 bg-white p-4"><Select label="Report period" value={mode} onChange={(event) => { setError(''); setLoading(true); setMode(event.target.value) }}><option value="daily">Daily</option><option value="monthly">Monthly</option></Select>{mode === 'daily' ? <label><span className="mb-1.5 block text-xs font-semibold text-slate-600">Business date</span><input className="h-10 rounded-lg border border-slate-200 px-3 text-sm" type="date" value={date} onChange={(event) => { setError(''); setLoading(true); setDate(event.target.value) }} /></label> : <label><span className="mb-1.5 block text-xs font-semibold text-slate-600">Month</span><input className="h-10 rounded-lg border border-slate-200 px-3 text-sm" type="month" value={month} onChange={(event) => { setError(''); setLoading(true); setMonth(event.target.value) }} /></label>}<p className="pb-2 text-xs text-slate-500">{from} — {to}</p></div>
    <ErrorBanner message={error} />

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Recognized sales" value={currency(stats.sales)} />
      <Metric label="Cash received" value={currency(stats.cash)} />
      <Metric label="Online received" value={currency(stats.online)} />
      <Metric label="Total expenses" value={currency(stats.expenses)} />
      <Metric label="Cash expenses" value={currency(stats.cashExpenses)} />
      <Metric label="Online expenses" value={currency(stats.onlineExpenses)} />
      <Metric label="Profit" value={currency(stats.profit)} />
      <Metric label="Orders" value={stats.count} detail={`${stats.paid} paid · ${stats.partial} partial · ${stats.unpaid} unpaid`} />
      <Metric label="Average daily sales" value={currency(stats.average)} detail="Per recorded business day" />
      <Metric label={mode === 'daily' ? 'Opening cash' : 'Period opening cash'} value={currency(stats.opening)} />
      <Metric label="Expected closing cash" value={currency(stats.expectedClosing)} />
      <Metric label="Actual closing cash" value={stats.actualClosing == null ? 'Not closed' : currency(stats.actualClosing)} />
      <Metric label="Cash difference" value={stats.cashDifference == null ? '—' : currency(stats.cashDifference)} />
    </section>

    <section className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
      <article className="rounded-2xl border border-slate-200/80 bg-white p-5"><h2 className="text-sm font-semibold text-slate-900">Sales, expenses, and profit</h2><p className="mt-1 text-xs text-slate-500">Sales are based on order totals, not payment sums.</p>{chartData.length ? <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid stroke="#edf0ee" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 10 }} /><YAxis tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => currency(value)} /><Legend /><Bar dataKey="sales" fill="#2f7158" radius={[4, 4, 0, 0]} /><Bar dataKey="expenses" fill="#d5a261" radius={[4, 4, 0, 0]} /><Bar dataKey="profit" fill="#7095aa" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty loading={loading} />}</article>
      <article className="rounded-2xl border border-slate-200/80 bg-white p-5"><h2 className="text-sm font-semibold text-slate-900">Collected payment mix</h2><p className="mt-1 text-xs text-slate-500">Cash vs manually recorded online payments</p>{stats.cash + stats.online > 0 ? <div className="mt-3 h-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={paymentData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={88} paddingAngle={4}>{paymentData.map((item, index) => <Cell key={item.name} fill={index ? '#d5a261' : '#2f7158'} />)}</Pie><Tooltip formatter={(value) => currency(value)} /><Legend /></PieChart></ResponsiveContainer></div> : <ChartEmpty loading={loading} />}</article>
    </section>

    <Table headers={['Business date', 'Status', 'Sales', 'Cash received', 'Expenses', 'Profit', 'Closing cash']} loading={loading} empty={!loading && report.days.length === 0 ? { title: 'No report data for this period', message: 'A business day must exist before the report can include activity.' } : null}>
      {report.days.map((item) => <tr key={item.id}><td className="px-4 py-3.5 font-medium">{item.business_date}</td><td className="px-4 py-3.5 capitalize">{item.status}</td><td className="px-4 py-3.5">{currency(item.total_sales)}</td><td className="px-4 py-3.5">{currency(item.cash_received + item.online_received)}</td><td className="px-4 py-3.5">{currency(item.total_expenses)}</td><td className="px-4 py-3.5 font-semibold">{currency(item.profit)}</td><td className="px-4 py-3.5">{currency(item.actual_closing_cash ?? item.expected_closing_cash)}</td></tr>)}
    </Table>

    {adjustments.length > 0 && <section className="space-y-3"><div><h2 className="text-sm font-semibold text-slate-900">Authorized adjustment history</h2><p className="mt-1 text-xs text-slate-500">Append-only correction entries with actor, reason, and source reference.</p></div><Table headers={['Date', 'Type', 'Source', 'Reason', 'Amount', 'Recorded']} loading={loading}>{adjustments.map((entry) => <tr key={entry.id}><td className="px-4 py-3.5">{entry.business_days?.business_date}</td><td className="px-4 py-3.5 capitalize">{entry.adjustment_type}</td><td className="px-4 py-3.5">{entry.orders?.order_number ?? entry.expenses?.expense_number ?? 'Cash balance'}</td><td className="max-w-xs px-4 py-3.5 text-slate-600">{entry.reason}</td><td className="px-4 py-3.5 font-semibold">{currency(entry.amount)}</td><td className="px-4 py-3.5 text-slate-500">{new Date(entry.created_at).toLocaleString()}</td></tr>)}</Table></section>}

    {showAdjustment && <Modal title="Record a closed-day correction" onClose={() => setShowAdjustment(false)}><AdjustmentForm days={report.days.filter((day) => day.status === 'closed')} onCancel={() => setShowAdjustment(false)} onSaved={async () => { setShowAdjustment(false); setNotice('Correction recorded in the audit history. Reports have been refreshed.'); setRevision((value) => value + 1) }} /></Modal>}
  </div>
}

function Metric({ label, value, detail }) { return <article className="rounded-2xl border border-slate-200/80 bg-white p-5"><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-4 text-xl font-semibold text-slate-900">{value}</p>{detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}</article> }
function ChartEmpty({ loading }) { return <div className="mt-4 grid h-64 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">{loading ? 'Loading report…' : 'No records for this period.'}</div> }

function AdjustmentForm({ days, onCancel, onSaved }) {
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(adjustmentSchema), defaultValues: { business_day_id: days[0]?.id ?? '', adjustment_type: 'sale', amount: '', reason: '', order_id: '', expense_id: '' } })
  const dayId = useWatch({ control, name: 'business_day_id' })
  const type = useWatch({ control, name: 'adjustment_type' })
  const sources = useAsyncData(() => getAdjustmentSources(dayId), dayId)
  const [submitError, setSubmitError] = useState('')

  async function submit(values) {
    setSubmitError('')
    try { await recordFinancialAdjustment({ businessDayId: values.business_day_id, type: values.adjustment_type, amount: values.amount, reason: values.reason, orderId: values.order_id, expenseId: values.expense_id }); await onSaved() }
    catch (saveError) { setSubmitError(saveError.message) }
  }

  return <form className="space-y-4" onSubmit={handleSubmit(submit)}>
    <Select label="Closed business day" error={errors.business_day_id?.message} {...register('business_day_id')}>{days.map((day) => <option key={day.id} value={day.id}>{day.business_date}</option>)}</Select>
    <Select label="Adjustment type" {...register('adjustment_type')}><option value="sale">Recognized sale correction</option><option value="refund">Refund correction (negative)</option><option value="expense">Expense correction</option><option value="cash">Expected cash correction</option></Select>
    {['sale', 'refund'].includes(type) && <Select label="Affected order" error={errors.order_id?.message} {...register('order_id')}><option value="">Choose an order</option>{(sources.data?.orders ?? []).map((order) => <option key={order.id} value={order.id}>{order.order_number} · {currency(order.total_amount)}</option>)}</Select>}
    {type === 'expense' && <Select label="Affected expense" error={errors.expense_id?.message} {...register('expense_id')}><option value="">Choose an expense</option>{(sources.data?.expenses ?? []).map((expense) => <option key={expense.id} value={expense.id}>{expense.expense_number} · {expense.title} ({expense.method})</option>)}</Select>}
    {sources.error && <ErrorBanner message={sources.error} onRetry={sources.reload} />}
    <Input label="Signed adjustment amount (Rs.)" type="number" step="0.01" error={errors.amount?.message} {...register('amount', { valueAsNumber: true })} />
    <p className="-mt-2 text-xs leading-5 text-slate-500">Enter negative amounts to reduce a sale/expense or correct cash downward. Refund corrections must be negative. This appends an immutable record; it does not reopen or edit the closed transaction.</p>
    <TextArea label="Reason (required)" rows="3" error={errors.reason?.message} {...register('reason')} />
    <ErrorBanner message={submitError} />
    <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button><Button disabled={isSubmitting || !days.length}>{isSubmitting ? 'Recording…' : 'Record correction'}</Button></div>
  </form>
}
