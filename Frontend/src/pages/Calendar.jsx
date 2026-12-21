import { useEffect, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import { endOfMonth, format, parseISO, startOfMonth, subDays } from 'date-fns'
import { getBusinessDays } from '../services/cafeData.js'
import { currency, dateLabel } from '../utils/format.js'
import { ErrorBanner, Modal, PageTitle, StatusPill } from '../components/common/ui.jsx'

const calendarInitialDate = new Date()

export default function CalendarPage() {
  const [range, setRange] = useState({ from: format(startOfMonth(calendarInitialDate), 'yyyy-MM-dd'), to: format(endOfMonth(calendarInitialDate), 'yyyy-MM-dd') })
  const [days, setDays] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    let active = true
    getBusinessDays(range.from, range.to).then((result) => { if (active) setDays(result) }).catch((loadError) => { if (active) setError(loadError.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [range])

  function updateRange(info) {
    const next = { from: info.startStr.slice(0, 10), to: format(subDays(parseISO(info.endStr.slice(0, 10)), 1), 'yyyy-MM-dd') }
    if (next.from !== range.from || next.to !== range.to) { setLoading(true); setRange(next) }
  }

  const events = days.map((day) => ({
    id: day.id,
    title: `Sales ${Math.round(Number(day.total_sales))} · Costs ${Math.round(Number(day.total_expenses))}`,
    start: day.business_date,
    allDay: true,
    backgroundColor: day.status === 'open' ? '#eaf2e9' : '#f1f5f9',
    borderColor: day.status === 'open' ? '#c8ddc8' : '#e2e8f0',
    textColor: day.status === 'open' ? '#174b3a' : '#475569',
    extendedProps: { summary: day },
  }))

  return <div className="space-y-6">
    <PageTitle title="Business calendar" description="Browse open and closed business days and their financial summaries." actions={<div className="flex items-center gap-2 text-xs text-slate-500"><span className="size-2 rounded-full bg-emerald-600" />Open <span className="ml-2 size-2 rounded-full bg-slate-400" />Closed</div>} />
    <ErrorBanner message={error} />
    <section className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-5">
      {loading && <div className="mb-3 text-xs text-slate-500">Updating business days…</div>}
      <FullCalendar plugins={[dayGridPlugin, interactionPlugin]} initialView="dayGridMonth" initialDate={calendarInitialDate} headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,dayGridWeek' }} height="auto" events={events} datesSet={updateRange} eventClick={(info) => setSelected(info.event.extendedProps.summary)} dateClick={(info) => setSelected(days.find((day) => day.business_date === info.dateStr) ?? { business_date: info.dateStr, status: 'no_records' })} />
    </section>
    {!days.length && !loading && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">No business day records in this calendar range yet. Opening a business day starts the calendar history.</div>}
    {selected && <Modal title={`Business day · ${selected.business_date}`} onClose={() => setSelected(null)}><DaySummary day={selected} /></Modal>}
  </div>
}

function DaySummary({ day }) {
  if (day.status === 'no_records') return <div className="space-y-3"><p className="text-sm text-slate-600">There is no saved business-day record for this date.</p><p className="text-xs text-slate-500">The calendar displays historical records; a past day cannot be opened from here.</p></div>
  const rows = [
    ['Status', day.status === 'open' ? 'Open' : 'Closed'], ['Opening cash', currency(day.opening_cash)],
    ['Sales', currency(day.total_sales)], ['Cash received', currency(day.cash_received)],
    ['Online received', currency(day.online_received)], ['Cash expenses', currency(day.cash_expenses)],
    ['Online expenses', currency(day.online_expenses)], ['Total expenses', currency(day.total_expenses)],
    ['Profit', currency(day.profit)], ['Expected closing cash', currency(day.expected_closing_cash)],
    ['Actual closing cash', day.actual_closing_cash == null ? 'Not closed' : currency(day.actual_closing_cash)],
    ['Cash difference', day.cash_difference == null ? '—' : currency(day.cash_difference)],
  ]
  return <div className="space-y-4"><div className="flex items-center justify-between"><span className="text-sm text-slate-500">{dateLabel(day.business_date)}</span><StatusPill tone={day.status === 'open' ? 'green' : 'neutral'}>{day.status}</StatusPill></div><div className="grid gap-x-6 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">{rows.slice(1).map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-slate-200/70 py-2 text-sm"><span className="text-slate-500">{label}</span><strong className="text-right text-slate-800">{value}</strong></div>)}</div></div>
}
