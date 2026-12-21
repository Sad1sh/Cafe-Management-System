import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Search, Trash2 } from 'lucide-react'
import { deleteExpense, getOpenBusinessDay, listExpenses, saveExpense } from '../services/cafeData.js'
import { currency, dateLabel, localDateTimeInputValue } from '../utils/format.js'
import { EXPENSE_CATEGORIES } from '../utils/constants.js'
import { expenseSchema } from '../validations/schemas.js'
import { Button, ErrorBanner, Input, Modal, PageTitle, Select, Table, TextArea } from '../components/common/ui.jsx'
import { useAsyncData } from '../hooks/useAsyncData.js'

export default function ExpensesPage() {
  const expenses = useAsyncData(listExpenses)
  const day = useAsyncData(getOpenBusinessDay)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const filtered = useMemo(() => (expenses.data ?? []).filter((expense) => {
    const titleMatch = !search || expense.title.toLowerCase().includes(search.toLowerCase()) || expense.expense_number.toLowerCase().includes(search.toLowerCase())
    const date = expense.expense_date?.slice(0, 10) ?? ''
    return titleMatch && (!category || expense.category === category) && (!from || date >= from) && (!to || date <= to)
  }), [expenses.data, search, category, from, to])

  async function removeExpense(expense) {
    if (!window.confirm(`Delete expense “${expense.title}”?`)) return
    setError('')
    try { await deleteExpense(expense.id); setNotice('Expense deleted.'); await expenses.reload() }
    catch (removeError) { setError(removeError.message) }
  }

  return <div className="space-y-6">
    <PageTitle title="Expenses" description="Track cafe costs by category and payment method."
      actions={<Button disabled={!day.data} onClick={() => { setError(''); setDialog({}) }}><Plus className="size-4" />Add expense</Button>} />
    {!day.data && !day.loading && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Start a business day from the dashboard before adding expenses.</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
    <ErrorBanner message={error || expenses.error || day.error} onRetry={() => { expenses.reload(); day.reload() }} />

    <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:grid-cols-2 xl:grid-cols-5">
      <label className="relative sm:col-span-2 xl:col-span-1"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Search expenses</span><Search className="absolute left-3 top-[34px] size-4 text-slate-400" /><input className="form-input h-10 rounded-lg pl-9 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title or expense ID" /></label>
      <Select label="Category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{EXPENSE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}</Select>
      <Input label="From date" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
      <Input label="To date" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
      <div className="flex items-end"><div className="w-full rounded-lg bg-slate-50 px-3 py-2"><p className="text-[11px] text-slate-500">Filtered total</p><p className="text-sm font-semibold text-slate-900">{currency(filtered.reduce((sum, item) => sum + Number(item.amount), 0))}</p></div></div>
    </div>

    <Table headers={['Expense', 'Date', 'Category', 'Method', 'Amount', 'Actions']} loading={expenses.loading} empty={!expenses.loading && filtered.length === 0 ? { title: 'No expenses found', message: 'Add an expense or change the search filters.' } : null}>
      {filtered.map((expense) => <tr key={expense.id} className="hover:bg-slate-50/60"><td className="px-4 py-3.5"><p className="font-semibold text-slate-800">{expense.title}</p><p className="mt-0.5 text-xs text-slate-500">{expense.expense_number}</p></td><td className="px-4 py-3.5 text-slate-600">{dateLabel(expense.expense_date, { dateStyle: 'medium' })}</td><td className="px-4 py-3.5 text-slate-600">{expense.category}</td><td className="px-4 py-3.5 capitalize text-slate-600">{expense.method}</td><td className="px-4 py-3.5 font-semibold">{currency(expense.amount)}</td><td className="px-4 py-3.5"><button className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50" onClick={() => setDialog({ expense })}>Edit</button><button className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700" aria-label={`Delete ${expense.title}`} onClick={() => removeExpense(expense)}><Trash2 className="size-4" /></button></td></tr>)}
    </Table>

    {dialog && <Modal title={dialog.expense ? 'Edit expense' : 'Add expense'} onClose={() => setDialog(null)}><ExpenseForm key={dialog.expense?.id ?? 'new'} expense={dialog.expense} dayId={day.data?.id} onCancel={() => setDialog(null)} onSaved={async () => { setDialog(null); setNotice(dialog.expense ? 'Expense updated.' : 'Expense saved.'); await expenses.reload() }} /></Modal>}
  </div>
}

function ExpenseForm({ expense, dayId, onCancel, onSaved }) {
  const date = expense?.expense_date ? localDateTimeInputValue(expense.expense_date) : localDateTimeInputValue()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(expenseSchema), defaultValues: { title: expense?.title ?? '', description: expense?.description ?? '', category: expense?.category ?? EXPENSE_CATEGORIES[0], amount: expense?.amount ?? '', method: expense?.method ?? 'cash', expense_date: date } })
  const [submitError, setSubmitError] = useState('')
  async function submit(values) {
    setSubmitError('')
    try { await saveExpense({ id: expense?.id, dayId, ...values, expenseDate: new Date(values.expense_date).toISOString() }); await onSaved() }
    catch (saveError) { setSubmitError(saveError.message) }
  }
  return <form className="space-y-4" onSubmit={handleSubmit(submit)}>
    <Input label="Expense title" placeholder="e.g. Milk delivery" error={errors.title?.message} {...register('title')} />
    <TextArea label="Description (optional)" rows="2" {...register('description')} />
    <div className="grid gap-4 sm:grid-cols-2"><Select label="Category" error={errors.category?.message} {...register('category')}>{EXPENSE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}</Select><Input label="Amount (Rs.)" type="number" min="0.01" step="0.01" error={errors.amount?.message} {...register('amount', { valueAsNumber: true })} /></div>
    <div className="grid gap-4 sm:grid-cols-2"><Select label="Payment method" {...register('method')}><option value="cash">Cash</option><option value="online">Online</option></Select><Input label="Expense date and time" type="datetime-local" error={errors.expense_date?.message} {...register('expense_date')} /></div>
    <ErrorBanner message={submitError} />
    <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button><Button disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save expense'}</Button></div>
  </form>
}
