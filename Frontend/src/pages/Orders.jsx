import { useMemo, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Search, Trash2 } from 'lucide-react'
import { addPayment, addSplitPayment, deleteOrder, getOpenBusinessDay, listOrders, saveOrder } from '../services/cafeData.js'
import { currency, dateLabel, localDateTimeInputValue, paymentStatusLabel } from '../utils/format.js'
import { paymentBreakdown } from '../utils/financials.js'
import { orderSchema, paymentSchema, splitPaymentSchema } from '../validations/schemas.js'
import { Button, ErrorBanner, Input, Modal, PageTitle, StatusPill, Table, TextArea } from '../components/common/ui.jsx'
import { useAsyncData } from '../hooks/useAsyncData.js'

export default function OrdersPage() {
  const orders = useAsyncData(listOrders)
  const day = useAsyncData(getOpenBusinessDay)
  const [search, setSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [pageError, setPageError] = useState('')

  const filtered = useMemo(() => (orders.data ?? []).filter((order) => {
    const date = order.business_days?.business_date ?? ''
    return (!search || order.order_number.toLowerCase().includes(search.toLowerCase()))
      && (!paymentFilter || order.payment_status === paymentFilter)
      && (!from || date >= from) && (!to || date <= to)
  }), [orders.data, search, paymentFilter, from, to])

  async function handleDelete(order) {
    if (!window.confirm(`Delete ${order.order_number}? Orders with recorded payments cannot be deleted.`)) return
    setPageError('')
    try {
      await deleteOrder(order.id)
      setNotice(`${order.order_number} deleted.`)
      await orders.reload()
    } catch (error) { setPageError(error.message) }
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Orders" description="Manually record cafe orders and payments. Paid orders are retained for financial history; unpaid orders can be deleted."
        actions={<Button onClick={() => { setNotice(''); setPageError(''); setDialog({ type: 'order' }) }} disabled={!day.data}><Plus className="size-4" />New order</Button>} />
      {!day.data && !day.loading && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">There is no open business day. Start one from the dashboard before adding orders.</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
      <ErrorBanner message={pageError || orders.error || day.error} onRetry={() => { setPageError(''); orders.reload(); day.reload() }} />

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 lg:flex-row lg:items-end">
        <label className="relative min-w-48 flex-1"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Search order number</span><Search className="absolute left-3 top-[34px] size-4 text-slate-400" /><input className="form-input h-10 rounded-lg pl-9 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ORD-…" /></label>
        <label><span className="mb-1.5 block text-xs font-semibold text-slate-600">Payment status</span><select className="controlClass h-10 min-w-40 rounded-lg border border-slate-200 bg-white px-3 text-sm" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="">All statuses</option><option value="paid">Paid</option><option value="partially_paid">Partially paid</option><option value="unpaid">Unpaid</option></select></label>
        <label><span className="mb-1.5 block text-xs font-semibold text-slate-600">From date</span><input type="date" className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label><span className="mb-1.5 block text-xs font-semibold text-slate-600">To date</span><input type="date" className="h-10 rounded-lg border border-slate-200 px-3 text-sm" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      </div>

      <Table headers={['Order', 'Business date', 'Items', 'Total', 'Payment status', 'Actions']} loading={orders.loading} empty={!orders.loading && filtered.length === 0 ? { title: 'No orders found', message: 'Create a manual order or adjust your filters.' } : null}>
        {filtered.map((order) => <tr key={order.id} className="hover:bg-slate-50/60">
          <td className="px-4 py-3.5"><p className="font-semibold text-slate-800">{order.customer_name || 'Walk-in'}</p><p className="mt-0.5 text-xs text-slate-500">{order.order_number} · {dateLabel(order.ordered_at, { dateStyle: 'short', timeStyle: 'short' })}</p></td>
          <td className="px-4 py-3.5 text-slate-600">{order.business_days?.business_date ?? '—'}</td>
          <td className="px-4 py-3.5 text-slate-600">{order.order_items?.length ?? 0} items</td>
          <td className="px-4 py-3.5 font-semibold text-slate-800">{currency(order.total_amount)}</td>
          <td className="px-4 py-3.5"><StatusPill tone={order.payment_status === 'paid' ? 'green' : order.payment_status === 'partially_paid' ? 'amber' : 'red'}>{paymentStatusLabel(order.payment_status)}</StatusPill></td>
          <td className="px-4 py-3.5"><div className="flex gap-1"><button className="row-action" onClick={() => setDialog({ type: 'details', order })}>Details</button>{order.status === 'active' && day.data?.id === order.business_day_id && <><button className="row-action" onClick={() => setDialog({ type: 'order', order })}>Edit</button>{paymentBreakdown(order.total_amount, order.payments ?? []).outstanding > 0 && <button className="row-action" onClick={() => setDialog({ type: 'payment', order })}>Record payment</button>}{!order.payments?.length && <button className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Delete ${order.order_number}`} onClick={() => handleDelete(order)}><Trash2 className="size-4" /></button>}</>}</div></td>
        </tr>)}
      </Table>

      {dialog?.type === 'order' && <Modal title={dialog.order ? `Edit ${dialog.order.order_number}` : 'Create order'} wide onClose={() => setDialog(null)}><OrderForm key={dialog.order?.id ?? 'new'} order={dialog.order} dayId={day.data?.id} onCancel={() => setDialog(null)} onSaved={async (message) => { setDialog(null); setNotice(message); await orders.reload() }} /></Modal>}
      {dialog?.type === 'payment' && <Modal title={`Record payment · ${dialog.order.order_number}`} onClose={() => setDialog(null)}><PaymentForm order={dialog.order} onCancel={() => setDialog(null)} onSaved={async () => { setDialog(null); await orders.reload(); setNotice('Payment recorded.') }} /></Modal>}
      {dialog?.type === 'details' && <Modal title={`Order details · ${dialog.order.order_number}`} onClose={() => setDialog(null)}><OrderDetails order={dialog.order} /></Modal>}
    </div>
  )
}

function OrderForm({ order, dayId, onCancel, onSaved }) {
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      ordered_at: order?.ordered_at ? localDateTimeInputValue(order.ordered_at) : localDateTimeInputValue(),
      customer_name: order?.customer_name ?? 'Walk-in',
      notes: order?.notes ?? '',
      items: order?.order_items?.length ? order.order_items.map(({ item_name, description, quantity, unit_price }) => ({ item_name, description: description ?? '', quantity, unit_price })) : [{ item_name: '', description: '', quantity: 1, unit_price: '' }],
    },
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'items' })
  const items = useWatch({ control, name: 'items' }) ?? []
  const [submitError, setSubmitError] = useState('')
  const total = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0), 0)

  async function submit(values) {
    setSubmitError('')
    try {
      await saveOrder({ id: order?.id, dayId, ...values })
      await onSaved(order ? 'Order updated.' : 'Order created.')
    } catch (error) { setSubmitError(error.message) }
  }

  return <form className="space-y-5" onSubmit={handleSubmit(submit)}>
    <div className="grid gap-4 sm:grid-cols-2"><Input label="Customer name" placeholder="Walk-in" error={errors.customer_name?.message} {...register('customer_name')} /><div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs font-semibold text-slate-500">Order total</p><p className="mt-1 text-lg font-semibold text-slate-900">{currency(total)}</p></div><Input label="Order date and time" type="datetime-local" error={errors.ordered_at?.message} {...register('ordered_at')} /></div>
    <div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">Order items</h3><Button type="button" variant="secondary" className="min-h-9" onClick={() => append({ item_name: '', description: '', quantity: 1, unit_price: '' })}><Plus className="size-3.5" />Add item</Button></div>
      <div className="space-y-3">{fields.map((field, index) => <div key={field.id} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1.4fr_0.7fr_0.65fr_0.75fr_auto] sm:items-end">
        <Input label="Item name" placeholder="e.g. Cappuccino" error={errors.items?.[index]?.item_name?.message} {...register(`items.${index}.item_name`)} />
        <Input label="Description" placeholder="Optional" {...register(`items.${index}.description`)} />
        <Input label="Quantity" type="number" min="1" step="1" error={errors.items?.[index]?.quantity?.message} {...register(`items.${index}.quantity`, { valueAsNumber: true })} />
        <Input label="Unit price (Rs.)" type="number" min="0" step="0.01" error={errors.items?.[index]?.unit_price?.message} {...register(`items.${index}.unit_price`, { valueAsNumber: true })} />
        <button type="button" disabled={fields.length === 1} className="mb-1 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30" aria-label="Remove item" onClick={() => remove(index)}><Trash2 className="size-4" /></button>
        <p className="text-xs text-slate-500 sm:col-span-5">Line subtotal: <strong className="text-slate-700">{currency((Number(items[index]?.quantity) || 0) * (Number(items[index]?.unit_price) || 0))}</strong></p>
      </div>)}</div>{errors.items?.message && <p className="mt-2 text-xs text-rose-700">{errors.items.message}</p>}
    </div>
    <TextArea label="Order notes" rows="2" placeholder="Optional kitchen or service note" {...register('notes')} />
    <ErrorBanner message={submitError} />
    <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button disabled={isSubmitting}>{isSubmitting ? 'Saving…' : order ? 'Save changes' : 'Create order'}</Button></div>
  </form>
}

function PaymentForm({ order, onCancel, onSaved }) {
  const { paid, outstanding: remaining } = paymentBreakdown(order.total_amount, order.payments ?? [])
  const { control, register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(paymentSchema), defaultValues: { amount: remaining, note: '' } })
  const [method, setMethod] = useState('cash')
  const [splitOpen, setSplitOpen] = useState(false)
  const [splitAmounts, setSplitAmounts] = useState({ cash_amount: remaining, online_amount: 0 })
  const note = useWatch({ control, name: 'note' })
  const [submitError, setSubmitError] = useState('')
  async function submit(values) {
    if (method === 'split') {
      setSplitOpen(true)
      return
    }
    setSubmitError('')
    try { await addPayment({ orderId: order.id, dayId: order.business_day_id, ...values, method }); await onSaved() }
    catch (error) { setSubmitError(error.message) }
  }
  const splitTotal = Math.round(((Number(splitAmounts.cash_amount) || 0) + (Number(splitAmounts.online_amount) || 0)) * 100) / 100

  async function submitSplit() {
    setSubmitError('')
    const parsed = splitPaymentSchema.safeParse(splitAmounts)
    if (!parsed.success) { setSubmitError(parsed.error.issues[0]?.message ?? 'Enter valid split amounts.'); return }
    if (splitTotal > remaining) { setSubmitError(`Split total cannot exceed the outstanding balance of ${currency(remaining)}.`); return }
    try {
      await addSplitPayment({ orderId: order.id, cashAmount: parsed.data.cash_amount, onlineAmount: parsed.data.online_amount, note })
      setSplitOpen(false)
      await onSaved()
    } catch (error) { setSubmitError(error.message) }
  }

  return <form className="space-y-4" onSubmit={handleSubmit(submit)}>
    <div className="rounded-xl bg-slate-50 p-4 text-sm"><div className="flex justify-between"><span className="text-slate-500">Order total</span><strong>{currency(order.total_amount)}</strong></div><div className="mt-2 flex justify-between"><span className="text-slate-500">Already paid</span><strong>{currency(paid)}</strong></div><div className="mt-2 flex justify-between border-t border-slate-200 pt-2"><span className="font-semibold">Outstanding</span><strong className="text-emerald-800">{currency(remaining)}</strong></div></div>
    {remaining <= 0 ? <p className="text-sm text-emerald-800">This order is fully paid.</p> : <><fieldset><legend className="mb-2 block text-xs font-semibold text-slate-600">Payment method</legend><div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{[{ value: 'cash', label: 'Paid Via Cash' }, { value: 'online', label: 'Paid via Online' }, { value: 'split', label: 'Split Payment' }].map((option) => <button key={option.value} type="button" aria-pressed={method === option.value} className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition ${method === option.value ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-700/10' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`} onClick={() => { setMethod(option.value); setSubmitError(''); if (option.value === 'split') { setSplitAmounts({ cash_amount: remaining, online_amount: 0 }); setSplitOpen(true) } }}>{option.label}</button>)}</div></fieldset>{method === 'split' ? <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4"><p className="text-sm font-medium text-emerald-900">Split payment amounts</p><p className="mt-1 text-xs text-emerald-800">Cash: {currency(splitAmounts.cash_amount)} · Online: {currency(splitAmounts.online_amount)}</p><button type="button" className="mt-2 text-xs font-semibold text-emerald-800 underline" onClick={() => setSplitOpen(true)}>Edit cash and online amounts</button></div> : <Input label="Amount (Rs.)" type="number" min="0.01" max={remaining} step="0.01" error={errors.amount?.message} {...register('amount', { valueAsNumber: true })} />}<Input label="Note (optional)" {...register('note')} /></>}
    <ErrorBanner message={submitError} />
    <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onCancel}>Close</Button>{remaining > 0 && method !== 'split' && <Button disabled={isSubmitting}>{isSubmitting ? 'Recording…' : 'Record payment'}</Button>}</div>
    {splitOpen && <Modal title="Split payment amounts" onClose={() => setSplitOpen(false)}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Enter the amount received by each method. The combined amount must not exceed the outstanding balance of {currency(remaining)}.</p>
        <Input label="Paid via cash (Rs.)" type="number" min="0" max={remaining} step="0.01" value={splitAmounts.cash_amount} onChange={(event) => setSplitAmounts((values) => ({ ...values, cash_amount: event.target.value }))} />
        <Input label="Paid via online (Rs.)" type="number" min="0" max={remaining} step="0.01" value={splitAmounts.online_amount} onChange={(event) => setSplitAmounts((values) => ({ ...values, online_amount: event.target.value }))} />
        <div className="flex justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm"><span className="text-slate-600">Split total</span><strong className={splitTotal > remaining ? 'text-rose-700' : 'text-slate-900'}>{currency(splitTotal)}</strong></div>
        {splitTotal > remaining && <p role="alert" className="text-xs text-rose-700">Combined payment exceeds the outstanding balance.</p>}
        <ErrorBanner message={submitError} />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setSplitOpen(false)}>Back</Button><Button type="button" disabled={isSubmitting || splitTotal <= 0 || splitTotal > remaining} onClick={submitSplit}>{isSubmitting ? 'Recording…' : 'Record split payment'}</Button></div>
      </div>
    </Modal>}
  </form>
}

function OrderDetails({ order }) {
  const payments = order.payments ?? []
  const { cash, online } = paymentBreakdown(order.total_amount, payments)
  return <div className="space-y-5">
    <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"><Summary label="Customer" value={order.customer_name || 'Walk-in'} /><Summary label="Total" value={currency(order.total_amount)} /><Summary label="Cash received" value={currency(cash)} /><Summary label="Online received" value={currency(online)} /></div>
    <div><h3 className="mb-2 text-sm font-semibold">Items</h3><div className="divide-y divide-slate-100 rounded-xl border border-slate-200">{(order.order_items ?? []).map((item) => <div key={item.id} className="flex justify-between gap-4 px-3 py-2.5 text-sm"><span>{item.quantity} × {item.item_name}</span><strong>{currency(item.subtotal)}</strong></div>)}</div></div>
    <div><h3 className="mb-2 text-sm font-semibold">Payment history</h3>{payments.length ? <div className="space-y-2">{payments.map((payment) => <div key={payment.id} className="flex justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"><span className="capitalize text-slate-600">{payment.method} · {dateLabel(payment.paid_at, { dateStyle: 'short', timeStyle: 'short' })}</span><strong>{currency(payment.amount)}</strong></div>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No payments recorded.</p>}</div>
  </div>
}

function Summary({ label, value }) { return <div><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{value}</p></div> }
