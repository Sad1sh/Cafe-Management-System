import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, CalendarCheck, CircleDollarSign, ClipboardList, Coffee, CreditCard, LogOut, Plus, Wallet } from 'lucide-react'
import { closeBusinessDay, getDashboardData, getOpenBusinessDay, startBusinessDay } from '../services/cafeData.js'
import { currency, dateLabel, paymentStatusLabel } from '../utils/format.js'
import { Button, ErrorBanner, Input, Modal, PageTitle, StatusPill } from '../components/common/ui.jsx'
import { useAsyncData } from '../hooks/useAsyncData.js'

const cashSchema = z.object({ amount: z.coerce.number().min(0, 'Enter a zero or positive amount.') })
const openingCashSchema = z.object({ amount: z.preprocess((value) => value === '' || value == null ? undefined : value, z.coerce.number().min(0, 'Enter a zero or positive amount.').optional()) })

export default function DashboardPage() {
  const dashboard = useAsyncData(getDashboardData)
  const day = useAsyncData(getOpenBusinessDay)
  const [dialog, setDialog] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  async function refreshAll() { await Promise.all([dashboard.reload(), day.reload()]) }
  async function openDay(amount) {
    setActionError('')
    try {
      await startBusinessDay(amount)
      setDialog('')
      setNotice('Business day opened.')
      await refreshAll()
    } catch (error) { setActionError(error.message) }
  }
  async function closeDay(amount) {
    setActionError('')
    try {
      const closed = await closeBusinessDay(day.data.id, amount)
      setDialog('')
      setNotice(`Day closed. Cash difference: ${currency(closed.cash_difference)}. The next business day was opened automatically.`)
      await refreshAll()
    } catch (error) { setActionError(error.message) }
  }

  const summary = dashboard.data?.summary
  const dayStatus = day.data?.status ?? 'not_started'
  const chartDays = dashboard.data?.monthDays ?? []
  const dailyChart = chartDays.filter((item) => item.business_date.startsWith(day.data?.business_date?.slice(0, 7) ?? '')).map((item) => ({ ...item, label: item.business_date.slice(5) }))
  const monthlyChart = Object.values(chartDays.reduce((groups, item) => {
    const key = item.business_date.slice(0, 7)
    groups[key] ??= { month: dateLabel(`${key}-01`, { month: 'short' }), sales: 0 }
    groups[key].sales += Number(item.total_sales)
    return groups
  }, {}))
  const paymentSplit = [{ name: 'Cash', value: Number(summary?.cash_received ?? 0) }, { name: 'Online', value: Number(summary?.online_received ?? 0) }]
  const cashBalance = summary?.expected_closing_cash ?? summary?.opening_cash ?? 0

  return <div className="space-y-7">
    <PageTitle eyebrow="Your overview" title="Dashboard" description="Your cafe's performance and operations at a glance."
      actions={day.data ? <Button variant="secondary" onClick={() => { setActionError(''); setDialog('close') }}><LogOut className="size-4 rotate-180" />Close business day</Button> : <Button onClick={() => { setActionError(''); setDialog('open') }}><Plus className="size-4" />Open business day</Button>} />
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
    <ErrorBanner message={actionError || dashboard.error || day.error} onRetry={() => { dashboard.reload(); day.reload() }} />
    <section className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-900/10 bg-[#eaf2e9] p-5 sm:flex-row sm:items-center sm:p-6">
      <div className="flex items-start gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/80 text-emerald-900"><Coffee className="size-5" /></span><div><h2 className="font-semibold text-slate-900">{day.data ? `Business day · ${dateLabel(day.data.business_date)}` : 'No business day is open'}</h2><p className="mt-1 text-sm leading-6 text-slate-600">{day.data ? 'Sales, collections, expenses, and attendance are being recorded for this open day.' : 'Open a business day to record orders, payments, expenses, or attendance.'}</p></div></div>
      <StatusPill tone={dayStatus === 'open' ? 'green' : 'amber'}>{dayStatus === 'open' ? 'Open' : 'Needs opening balance'}</StatusPill>
    </section>
    <section aria-label="Financial summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={CircleDollarSign} label="Today's total sales" value={currency(summary?.total_sales)} sub="Active order totals, counted once" tone="green" />
      <Metric icon={Wallet} label="Cash received" value={currency(summary?.cash_received)} sub="Cash payment transactions" />
      <Metric icon={CreditCard} label="Online received" value={currency(summary?.online_received)} sub="Online payment transactions" />
      <Metric icon={ClipboardList} label="Today's expenses" value={currency(summary?.total_expenses)} sub={`Cash ${currency(summary?.cash_expenses)} · Online ${currency(summary?.online_expenses)}`} />
      <Metric icon={ArrowUpRight} label="Today's profit" value={currency(summary?.profit)} sub="Recognized sales less expenses" tone="green" />
      <Metric icon={Wallet} label="Opening cash" value={currency(summary?.opening_cash)} sub="Carried from the prior close" />
      <Metric icon={ArrowDownRight} label="Expected closing cash" value={currency(cashBalance)} sub="Opening + cash received − cash expenses" />
      <Metric icon={ClipboardList} label="Orders today" value={summary?.order_count ?? 0} sub={`${summary?.paid_orders ?? 0} paid · ${summary?.partially_paid_orders ?? 0} partial · ${summary?.unpaid_orders ?? 0} unpaid`} />
    </section>
    <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
      <article className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-900">This month · sales and expenses</h2><p className="mt-1 text-xs text-slate-500">Recognized order sales and recorded costs, by business day</p></div><CalendarCheck className="size-5 text-slate-300" /></div>
        {dailyChart.length ? <div className="mt-5 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={dailyChart} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}><CartesianGrid stroke="#edf0ee" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(value) => `${Math.round(value / 1000)}k`} /><Tooltip formatter={(value) => currency(value)} /><Legend /><Bar dataKey="total_sales" name="Sales" fill="#2f7158" radius={[4, 4, 0, 0]} /><Bar dataKey="total_expenses" name="Expenses" fill="#d5a261" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <ChartEmpty text="Sales chart appears after your first business day." />}
      </article>
      <article className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-900">Today's operations</h2><p className="mt-1 text-xs text-slate-500">Orders and staff attendance</p></div><ClipboardList className="size-5 text-slate-300" /></div><div className="mt-6 space-y-3"><Info label="Paid orders" value={summary?.paid_orders ?? 0} /><Info label="Partially paid" value={summary?.partially_paid_orders ?? 0} /><Info label="Unpaid" value={summary?.unpaid_orders ?? 0} /><Info label="Employees present" value={summary?.employees_present ?? 0} /><Info label="Employees on leave" value={summary?.employees_on_leave ?? 0} /></div></article>
    </section>

    <section className="grid gap-5 xl:grid-cols-2">
      <article className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold text-slate-900">Monthly sales trend</h2><p className="mt-1 text-xs text-slate-500">Recognized sales across the last six calendar months</p>{monthlyChart.length ? <div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyChart}><CartesianGrid stroke="#edf0ee" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => currency(value)} /><Line dataKey="sales" name="Sales" stroke="#2f7158" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div> : <ChartEmpty text="Monthly sales history appears after business days are recorded." />}</article>
      <article className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold text-slate-900">Today's payment mix</h2><p className="mt-1 text-xs text-slate-500">Cash vs online collected; sales are reported separately</p>{paymentSplit.some((payment) => payment.value > 0) ? <div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={paymentSplit} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={4}>{paymentSplit.map((item, index) => <Cell key={item.name} fill={index === 0 ? '#2f7158' : '#d5a261'} />)}</Pie><Tooltip formatter={(value) => currency(value)} /><Legend /></PieChart></ResponsiveContainer></div> : <ChartEmpty text="Payment comparison appears after the first payment is recorded." />}</article>
    </section>
    <section className="grid gap-5 xl:grid-cols-2">
      <article className="rounded-2xl border border-slate-200/80 bg-white"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-semibold text-slate-900">Recent orders</h2><p className="mt-1 text-xs text-slate-500">Latest orders for this business day</p></div></div>{dashboard.data?.recentOrders?.length ? <div className="divide-y divide-slate-100">{dashboard.data.recentOrders.map((order) => <div key={order.id} className="flex items-center justify-between gap-4 px-5 py-3.5"><div><p className="text-sm font-semibold text-slate-800">{order.order_number}</p><p className="mt-0.5 text-xs text-slate-500">{dateLabel(order.ordered_at, { timeStyle: 'short' })} · {paymentStatusLabel(order.payment_status)}</p></div><strong className="text-sm">{currency(order.total_amount)}</strong></div>)}</div> : <p className="px-5 py-9 text-center text-sm text-slate-500">No orders recorded for this day yet.</p>}</article>
      <article className="rounded-2xl border border-slate-200/80 bg-white"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-slate-900">Recent expenses</h2><p className="mt-1 text-xs text-slate-500">Newest cash and online expenses</p></div>{dashboard.data?.recentExpenses?.length ? <div className="divide-y divide-slate-100">{dashboard.data.recentExpenses.map((expense) => <div key={expense.id} className="flex items-center justify-between gap-4 px-5 py-3.5"><div><p className="text-sm font-semibold text-slate-800">{expense.title}</p><p className="mt-0.5 text-xs capitalize text-slate-500">{expense.method} · {dateLabel(expense.expense_date, { timeStyle: 'short' })}</p></div><strong className="text-sm">{currency(expense.amount)}</strong></div>)}</div> : <p className="px-5 py-9 text-center text-sm text-slate-500">No expenses recorded for this day yet.</p>}</article>
    </section>
    {dialog === 'open' && <Modal title="Open business day" onClose={() => setDialog('')}><OpenDayForm error={actionError} onSubmit={openDay} onCancel={() => setDialog('')} /></Modal>}
    {dialog === 'close' && <Modal title="Review and close business day" onClose={() => setDialog('')} wide><CloseDayForm day={day.data} summary={summary} error={actionError} onSubmit={closeDay} onCancel={() => setDialog('')} /></Modal>}
  </div>
}

function Metric({ icon: Icon, label, value, sub, tone }) { return <article className="rounded-2xl border border-slate-200/80 bg-white p-5"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">{label}</span><span className={`grid size-9 place-items-center rounded-xl ${tone === 'green' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-400'}`}><Icon className="size-[18px]" /></span></div><p className="mt-5 text-xl font-semibold tracking-tight text-slate-900">{value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{sub}</p></article> }
function Info({ label, value }) { return <div className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-3"><span className="text-sm text-slate-600">{label}</span><strong className="text-sm text-slate-900">{value}</strong></div> }
function ChartEmpty({ text }) { return <div className="mt-5 grid h-64 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 text-center text-sm text-slate-500">{text}</div> }

function OpenDayForm({ error, onSubmit, onCancel }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(openingCashSchema), defaultValues: { amount: '' } })
  const [submitError, setSubmitError] = useState('')
  async function submit(values) {
    setSubmitError('')
    try { await onSubmit(values.amount) } catch (submitErr) { setSubmitError(submitErr.message) }
  }
  return <form className="space-y-4" onSubmit={handleSubmit(submit)}><p className="text-sm leading-6 text-slate-600">Opening cash is carried forward automatically from the last actual close. If this is the first day, enter the cash currently in the register.</p><Input label="First-day opening cash (Rs.)" type="number" min="0" step="0.01" placeholder="Leave blank if a prior close exists" error={errors.amount?.message} {...register('amount')} /><ErrorBanner message={error || submitError} /><div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button><Button disabled={isSubmitting}>Open business day</Button></div></form>
}

function CloseDayForm({ day, summary = {}, error, onSubmit, onCancel }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(cashSchema), defaultValues: { amount: '' } })
  const [submitError, setSubmitError] = useState('')
  async function submit(values) {
    if (!window.confirm('Close this business day? This cannot be undone through normal editing, and the next day will open automatically.')) return
    setSubmitError('')
    try { await onSubmit(values.amount) } catch (submitErr) { setSubmitError(submitErr.message) }
  }
  const rows = [
    ['Business date', day?.business_date ?? '—'], ['Opening cash balance', currency(summary.opening_cash)],
    ['Cash payments received', currency(summary.cash_received)], ['Online payments received', currency(summary.online_received)],
    ['Cash expenses', currency(summary.cash_expenses)], ['Online expenses', currency(summary.online_expenses)],
    ['Recognized sales', currency(summary.total_sales)], ['Total expenses', currency(summary.total_expenses)],
    ['Profit', currency(summary.profit)], ['Expected closing cash', currency(summary.expected_closing_cash)],
  ]
  return <form className="space-y-5" onSubmit={handleSubmit(submit)}><p className="text-sm text-slate-600">Review the database totals and enter the physical cash count. Online transactions are excluded from the cash estimate.</p><div className="grid gap-2 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-slate-200/70 py-2 text-sm last:border-0"><span className="text-slate-500">{label}</span><strong className="text-slate-900">{value}</strong></div>)}</div><Input label="Actual closing cash counted (Rs.)" type="number" min="0" step="0.01" error={errors.amount?.message} {...register('amount')} /><p className="text-xs leading-5 text-slate-500">Cash difference will be recorded as actual cash minus expected cash. Closing and opening the next business day happen atomically.</p><ErrorBanner message={error || submitError} /><div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button><Button disabled={isSubmitting}>{isSubmitting ? 'Closing…' : 'Confirm day close'}</Button></div></form>
}
