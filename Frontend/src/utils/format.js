export const currency = (amount = 0) => `Rs. ${new Intl.NumberFormat('en-NP', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(Number(amount) || 0)}`

export const dateLabel = (value, options = { dateStyle: 'medium' }) => value
  ? new Intl.DateTimeFormat('en', { ...options, timeZone: 'Asia/Kathmandu' }).format(new Date(value))
  : '—'

export const paymentStatusLabel = (status) => ({
  paid: 'Paid', partially_paid: 'Partially paid', unpaid: 'Unpaid',
}[status] ?? status)

export const localDateTimeInputValue = (value = new Date()) => {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export const localDateInputValue = (value = new Date()) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function downloadCsv(filename, rows) {
  if (!rows.length) return
  const columns = Object.keys(rows[0])
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = [columns.map(escape).join(','), ...rows.map((row) => columns.map((key) => escape(row[key])).join(','))].join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
