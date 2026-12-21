import { format, parseISO, startOfMonth, subMonths } from 'date-fns'
import { formatInTimeZone } from 'date-fns-tz'
import { supabase } from './supabase.js'

function client() {
  if (!supabase) throw new Error('Supabase is not configured. Set Frontend/.env.local first.')
  return supabase
}

function unwrap(result) {
  if (result.error) throw result.error
  return result.data
}

export const todayInCafeTimezone = () => formatInTimeZone(new Date(), 'Asia/Kathmandu', 'yyyy-MM-dd')

export async function getOpenBusinessDay() {
  return unwrap(await client().from('business_days').select('*').eq('status', 'open').maybeSingle())
}

export async function getBusinessDaySummary(dayId) {
  return unwrap(await client().from('business_day_summary').select('*').eq('id', dayId).single())
}

export async function getBusinessDays(from, to) {
  return unwrap(await client().from('business_day_summary').select('*').gte('business_date', from).lte('business_date', to).order('business_date'))
}

export async function startBusinessDay(openingCash) {
  return unwrap(await client().rpc('start_business_day', {
    p_business_date: todayInCafeTimezone(),
    p_opening_cash: openingCash === '' || openingCash == null ? null : Number(openingCash),
  }))
}

export async function closeBusinessDay(dayId, actualCash) {
  return unwrap(await client().rpc('close_business_day', {
    p_business_day_id: dayId,
    p_actual_closing_cash: Number(actualCash),
  }))
}

export async function getDashboardData() {
  const api = client()
  const day = await getOpenBusinessDay()
  if (!day) return { day: null, summary: null, recentOrders: [], recentExpenses: [], monthDays: [] }

  const monthStart = format(startOfMonth(subMonths(parseISO(day.business_date), 5)), 'yyyy-MM-dd')
  const [summary, orders, expenses, days] = await Promise.all([
    getBusinessDaySummary(day.id),
    api.from('orders').select('id,order_number,ordered_at,total_amount,payment_status,status').eq('business_day_id', day.id).order('ordered_at', { ascending: false }).limit(6),
    api.from('expenses').select('id,expense_number,title,amount,method,expense_date').eq('business_day_id', day.id).order('expense_date', { ascending: false }).limit(5),
    api.from('business_day_summary').select('business_date,total_sales,cash_received,online_received,total_expenses,profit').gte('business_date', monthStart).lte('business_date', day.business_date).order('business_date'),
  ])
  return {
    day,
    summary,
    recentOrders: unwrap(orders) ?? [],
    recentExpenses: unwrap(expenses) ?? [],
    monthDays: unwrap(days) ?? [],
  }
}

export async function listOrders({ search = '', status = '', from = '', to = '' } = {}) {
  let query = client().from('orders').select('*,business_days!inner(business_date),order_items(*),payments(*)').order('ordered_at', { ascending: false })
  if (status) query = query.eq('payment_status', status)
  if (from) query = query.gte('business_days.business_date', from)
  if (to) query = query.lte('business_days.business_date', to)
  if (search.trim()) query = query.ilike('order_number', `%${search.trim()}%`)
  return unwrap(await query)
}

export async function saveOrder({ id, dayId, orderedAt, customer_name, notes, items }) {
  const payload = {
    p_ordered_at: orderedAt ? new Date(orderedAt).toISOString() : new Date().toISOString(),
    p_customer_name: customer_name?.trim() || 'Walk-in',
    p_notes: notes || null,
    p_items: items.map((item) => ({
      item_name: item.item_name.trim(),
      description: item.description?.trim() || null,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
    })),
  }
  if (id) return unwrap(await client().rpc('update_order_with_items', { p_order_id: id, ...payload }))
  return unwrap(await client().rpc('create_order_with_items', { p_business_day_id: dayId, ...payload }))
}

export async function deleteOrder(id) {
  return unwrap(await client().rpc('delete_unpaid_order', { p_order_id: id }))
}

export async function addPayment({ orderId, dayId, method, amount, paidAt, note }) {
  return unwrap(await client().from('payments').insert({
    order_id: orderId,
    business_day_id: dayId,
    method,
    amount: Number(amount),
    paid_at: paidAt || new Date().toISOString(),
    note: note || null,
  }).select().single())
}

export async function addSplitPayment({ orderId, cashAmount, onlineAmount, note }) {
  return unwrap(await client().rpc('record_split_payment', {
    p_order_id: orderId,
    p_cash_amount: Number(cashAmount) || 0,
    p_online_amount: Number(onlineAmount) || 0,
    p_note: note || null,
  }))
}

export async function listExpenses({ search = '', category = '', from = '', to = '' } = {}) {
  let query = client().from('expenses').select('*,business_days!inner(business_date)').order('expense_date', { ascending: false })
  if (category) query = query.eq('category', category)
  if (from) query = query.gte('business_days.business_date', from)
  if (to) query = query.lte('business_days.business_date', to)
  if (search.trim()) query = query.ilike('title', `%${search.trim()}%`)
  return unwrap(await query)
}

export async function saveExpense({ id, dayId, title, description, category, amount, method, expenseDate }) {
  const values = {
    title: title.trim(), description: description.trim() || null, category,
    amount: Number(amount), method, expense_date: expenseDate || new Date().toISOString(),
  }
  if (id) return unwrap(await client().from('expenses').update(values).eq('id', id).select().single())
  return unwrap(await client().from('expenses').insert({ ...values, business_day_id: dayId }).select().single())
}

export async function deleteExpense(id) {
  return unwrap(await client().from('expenses').delete().eq('id', id))
}

export async function listEmployees({ search = '', status = '' } = {}) {
  let query = client().from('employees').select('*').order('full_name')
  if (status) query = query.eq('employment_status', status)
  if (search.trim()) query = query.ilike('full_name', `%${search.trim()}%`)
  return unwrap(await query)
}

export async function saveEmployee({ id, ...employee }) {
  const values = {
    full_name: employee.full_name.trim(), contact_number: employee.contact_number.trim() || null,
    address: employee.address.trim() || null, position: employee.position.trim(),
    joining_date: employee.joining_date, employment_status: employee.employment_status,
  }
  if (id) return unwrap(await client().from('employees').update(values).eq('id', id).select().single())
  return unwrap(await client().from('employees').insert(values).select().single())
}

export async function listAttendance({ from = '', to = '' } = {}) {
  let query = client().from('attendance').select('*,employees!inner(id,employee_number,full_name,position,employment_status)').order('attendance_date', { ascending: false })
  if (from) query = query.gte('attendance_date', from)
  if (to) query = query.lte('attendance_date', to)
  return unwrap(await query)
}

export async function saveAttendance({ id, employeeId, dayId, date, status, checkIn, checkOut, note }) {
  const values = {
    employee_id: employeeId, business_day_id: dayId, attendance_date: date, status,
    check_in: checkIn || null, check_out: checkOut || null, note: note || null,
  }
  if (id) return unwrap(await client().from('attendance').update(values).eq('id', id).select().single())
  return unwrap(await client().from('attendance').upsert(values, { onConflict: 'employee_id,attendance_date' }).select().single())
}

export async function getReport({ from, to }) {
  const api = client()
  const [days, orders, employees] = await Promise.all([
    api.from('business_day_summary').select('*').gte('business_date', from).lte('business_date', to).order('business_date'),
    api.from('orders').select('id,total_amount,payment_status,status,business_days!inner(business_date)').gte('business_days.business_date', from).lte('business_days.business_date', to),
    api.from('attendance').select('id,status').gte('attendance_date', from).lte('attendance_date', to),
  ])
  return { days: unwrap(days) ?? [], orders: unwrap(orders) ?? [], attendance: unwrap(employees) ?? [] }
}

export async function getAdjustmentSources(dayId) {
  const api = client()
  const [orders, expenses] = await Promise.all([
    api.from('orders').select('id,order_number,total_amount,status').eq('business_day_id', dayId).order('ordered_at', { ascending: false }),
    api.from('expenses').select('id,expense_number,title,amount,method').eq('business_day_id', dayId).order('expense_date', { ascending: false }),
  ])
  return { orders: unwrap(orders) ?? [], expenses: unwrap(expenses) ?? [] }
}

export async function recordFinancialAdjustment({ businessDayId, type, amount, reason, orderId, expenseId }) {
  return unwrap(await client().rpc('record_financial_adjustment', {
    p_business_day_id: businessDayId,
    p_adjustment_type: type,
    p_amount: Number(amount),
    p_reason: reason.trim(),
    p_order_id: orderId || null,
    p_expense_id: expenseId || null,
  }))
}

export async function listFinancialAdjustments({ from, to }) {
  const query = client().from('financial_adjustments')
    .select('*,business_days!inner(business_date),orders(order_number),expenses(expense_number,title)')
    .gte('business_days.business_date', from)
    .lte('business_days.business_date', to)
    .order('created_at', { ascending: false })
  return unwrap(await query)
}

export async function getHistoricalOrders(dayId) {
  return unwrap(await client().from('orders').select('*,order_items(*),payments(*)').eq('business_day_id', dayId).order('ordered_at', { ascending: false }))
}
