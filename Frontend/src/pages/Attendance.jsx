import { useMemo, useState } from 'react'
import { CalendarDays, Check, LogIn, LogOut } from 'lucide-react'
import { getOpenBusinessDay, listAttendance, listEmployees, saveAttendance, todayInCafeTimezone } from '../services/cafeData.js'
import { dateLabel } from '../utils/format.js'
import { ErrorBanner, PageTitle, StatusPill, Table } from '../components/common/ui.jsx'
import { useAsyncData } from '../hooks/useAsyncData.js'

const EMPTY_LIST = Object.freeze([])

export default function AttendancePage() {
  const [selectedDate, setSelectedDate] = useState(todayInCafeTimezone())
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const day = useAsyncData(getOpenBusinessDay)
  const employees = useAsyncData(() => listEmployees({ status: 'active' }))
  const attendance = useAsyncData(() => listAttendance({ from: selectedDate, to: selectedDate }), selectedDate)
  const records = attendance.data ?? EMPTY_LIST
  const staff = employees.data ?? EMPTY_LIST
  const editable = Boolean(day.data && day.data.business_date === selectedDate && day.data.status === 'open')
  const present = records.filter((record) => record.status === 'present').length
  const leave = records.filter((record) => record.status === 'on_leave').length

  async function mark(employee, status) {
    setActionError('')
    setNotice('')
    if (!editable) { setActionError('Attendance can only be recorded for the currently open business date.'); return }
    const old = records.find((record) => record.employee_id === employee.id)
    const now = new Date().toISOString()
    try {
      await saveAttendance({ id: old?.id, employeeId: employee.id, dayId: day.data.id, date: selectedDate, status, checkIn: status === 'present' ? old?.check_in ?? now : null, checkOut: status === 'present' ? old?.check_out ?? null : null, note: old?.note ?? '' })
      setNotice(status === 'present' ? `${employee.full_name} marked present.` : `${employee.full_name} marked ${status.replace('_', ' ')}.`)
      await attendance.reload()
    } catch (error) { setActionError(error.message) }
  }

  async function checkOut(employee, record) {
    if (!record?.check_in) return
    setActionError('')
    try {
      await saveAttendance({ id: record.id, employeeId: employee.id, dayId: day.data.id, date: selectedDate, status: 'present', checkIn: record.check_in, checkOut: new Date().toISOString(), note: record.note ?? '' })
      setNotice(`${employee.full_name} checked out.`)
      await attendance.reload()
    } catch (error) { setActionError(error.message) }
  }

  const merged = useMemo(() => staff.map((employee) => ({ employee, record: records.find((record) => record.employee_id === employee.id) })), [staff, records])

  return <div className="space-y-6">
    <PageTitle title="Attendance" description="Record daily attendance, check-ins, and check-outs."
      actions={<label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3"><CalendarDays className="size-4 text-slate-400" /><input aria-label="Attendance date" className="h-10 bg-transparent text-sm outline-none" type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} /></label>} />
    {!editable && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Viewing only. Attendance updates are available for the open business date{day.data ? ` (${day.data.business_date})` : ''}.</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
    <ErrorBanner message={actionError || day.error || employees.error || attendance.error} onRetry={() => { day.reload(); employees.reload(); attendance.reload() }} />
    <div className="grid gap-4 sm:grid-cols-3"><Summary label="Active employees" value={staff.length} /><Summary label="Present" value={present} /><Summary label="On leave" value={leave} /></div>
    <Table headers={['Employee', 'Status', 'Check-in', 'Check-out', 'Actions']} loading={employees.loading || attendance.loading} empty={!employees.loading && staff.length === 0 ? { title: 'No active employees', message: 'Add employees before recording attendance.' } : null}>
      {merged.map(({ employee, record }) => <tr key={employee.id} className="hover:bg-slate-50/60"><td className="px-4 py-3.5"><p className="font-semibold text-slate-800">{employee.full_name}</p><p className="text-xs text-slate-500">{employee.position} · {employee.employee_number}</p></td><td className="px-4 py-3.5"><StatusPill tone={record?.status === 'present' ? 'green' : record?.status === 'on_leave' ? 'amber' : 'neutral'}>{record?.status === 'on_leave' ? 'On leave' : record?.status ?? 'Not marked'}</StatusPill></td><td className="px-4 py-3.5 text-slate-600">{record?.check_in ? dateLabel(record.check_in, { timeStyle: 'short' }) : '—'}</td><td className="px-4 py-3.5 text-slate-600">{record?.check_out ? dateLabel(record.check_out, { timeStyle: 'short' }) : record?.check_in ? 'In shift' : '—'}</td><td className="px-4 py-3.5"><div className="flex flex-wrap gap-1">{!record && <><button disabled={!editable} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40" onClick={() => mark(employee, 'present')}><LogIn className="size-3.5" />Check in</button><button disabled={!editable} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40" onClick={() => mark(employee, 'on_leave')}>On leave</button><button disabled={!editable} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40" onClick={() => mark(employee, 'absent')}>Absent</button></>}{record?.status === 'present' && !record.check_out && <button disabled={!editable} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40" onClick={() => checkOut(employee, record)}><LogOut className="size-3.5" />Check out</button>}{record?.status === 'present' && record.check_out && <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-500"><Check className="size-3.5" />Shift complete</span>}{record && record.status !== 'present' && <button disabled={!editable} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40" onClick={() => mark(employee, 'present')}>Mark present</button>}</div></td></tr>)}
    </Table>
  </div>
}

function Summary({ label, value }) { return <article className="rounded-2xl border border-slate-200/80 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p></article> }
