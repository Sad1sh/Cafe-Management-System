import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Search, UserRound } from 'lucide-react'
import { listEmployees, saveEmployee } from '../services/cafeData.js'
import { dateLabel, localDateInputValue } from '../utils/format.js'
import { employeeSchema } from '../validations/schemas.js'
import { Button, ErrorBanner, Input, Modal, PageTitle, Select, StatusPill, Table, TextArea } from '../components/common/ui.jsx'
import { useAsyncData } from '../hooks/useAsyncData.js'

export default function EmployeesPage() {
  const employees = useAsyncData(listEmployees)
  const [dialog, setDialog] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const rows = useMemo(() => (employees.data ?? []).filter((employee) => (!search || employee.full_name.toLowerCase().includes(search.toLowerCase()) || employee.employee_number.toLowerCase().includes(search.toLowerCase())) && (!status || employee.employment_status === status)), [employees.data, search, status])

  return <div className="space-y-6">
    <PageTitle title="Employees" description="Maintain the cafe staff registry. Deactivate former employees to preserve their history." actions={<Button onClick={() => { setError(''); setDialog({}) }}><Plus className="size-4" />Add employee</Button>} />
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
    <ErrorBanner message={error || employees.error} onRetry={employees.reload} />
    <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:grid-cols-[1fr_220px]"><label className="relative"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Search staff</span><Search className="absolute left-3 top-[34px] size-4 text-slate-400" /><input className="form-input h-10 rounded-lg pl-9 text-sm" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or employee ID" /></label><Select label="Employment status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All employees</option><option value="active">Active</option><option value="inactive">Inactive</option></Select></div>
    <Table headers={['Employee', 'Position', 'Contact', 'Joined', 'Status', 'Actions']} loading={employees.loading} empty={!employees.loading && rows.length === 0 ? { title: 'No employees found', message: 'Add a staff record or change your search.' } : null}>
      {rows.map((employee) => <tr key={employee.id} className="hover:bg-slate-50/60"><td className="px-4 py-3.5"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-emerald-50 text-emerald-800"><UserRound className="size-4" /></span><span><span className="block font-semibold text-slate-800">{employee.full_name}</span><span className="block text-xs text-slate-500">{employee.employee_number}</span></span></div></td><td className="px-4 py-3.5 text-slate-600">{employee.position}</td><td className="px-4 py-3.5 text-slate-600">{employee.contact_number || '—'}</td><td className="px-4 py-3.5 text-slate-600">{dateLabel(employee.joining_date)}</td><td className="px-4 py-3.5"><StatusPill tone={employee.employment_status === 'active' ? 'green' : 'neutral'}>{employee.employment_status}</StatusPill></td><td className="px-4 py-3.5"><button className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50" onClick={() => setDialog({ employee })}>Edit</button></td></tr>)}
    </Table>
    {dialog && <Modal title={dialog.employee ? 'Edit employee' : 'Add employee'} onClose={() => setDialog(null)}><EmployeeForm key={dialog.employee?.id ?? 'new'} employee={dialog.employee} onCancel={() => setDialog(null)} onSaved={async () => { setDialog(null); setNotice(dialog.employee ? 'Employee updated.' : 'Employee added.'); await employees.reload() }} /></Modal>}
  </div>
}

function EmployeeForm({ employee, onCancel, onSaved }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(employeeSchema), defaultValues: { full_name: employee?.full_name ?? '', contact_number: employee?.contact_number ?? '', address: employee?.address ?? '', position: employee?.position ?? '', joining_date: employee?.joining_date ?? localDateInputValue(), employment_status: employee?.employment_status ?? 'active' } })
  const [submitError, setSubmitError] = useState('')
  async function submit(values) {
    setSubmitError('')
    try { await saveEmployee({ id: employee?.id, ...values }); await onSaved() }
    catch (saveError) { setSubmitError(saveError.message) }
  }
  return <form className="space-y-4" onSubmit={handleSubmit(submit)}>
    <Input label="Full name" error={errors.full_name?.message} {...register('full_name')} />
    <div className="grid gap-4 sm:grid-cols-2"><Input label="Contact number" {...register('contact_number')} /><Input label="Job position" error={errors.position?.message} {...register('position')} /></div>
    <TextArea label="Address" rows="2" {...register('address')} />
    <div className="grid gap-4 sm:grid-cols-2"><Input label="Joining date" type="date" error={errors.joining_date?.message} {...register('joining_date')} /><Select label="Employment status" {...register('employment_status')}><option value="active">Active</option><option value="inactive">Inactive</option></Select></div>
    <ErrorBanner message={submitError} />
    <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button><Button disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save employee'}</Button></div>
  </form>
}
