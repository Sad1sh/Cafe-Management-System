import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const migrationUrls = [
  new URL('../../../Backend/supabase/migrations/202612210001_cafe_core.sql', import.meta.url),
  new URL('../../../Backend/supabase/migrations/202612210002_split_payment.sql', import.meta.url),
  new URL('../../../Backend/supabase/migrations/202612210003_safe_order_delete.sql', import.meta.url),
  new URL('../../../Backend/supabase/migrations/202612210004_order_customer_name.sql', import.meta.url),
]
const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date())
const nextDate = (() => { const date = new Date(`${businessDate}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().slice(0, 10) })()
const orderTimestamp = `${businessDate} 12:00:00+05:45`

test('PostgreSQL migration enforces orders, payments, closed days, and atomic cash carry-forward', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (
        id uuid primary key,
        email text,
        raw_user_meta_data jsonb not null default '{}'::jsonb
      );
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
    `)
    for (const migrationUrl of migrationUrls) await db.exec(await readFile(migrationUrl, 'utf8'))

    const userId = randomUUID()
    await db.query('insert into auth.users(id, email) values ($1, $2)', [userId, 'owner@example.test'])
    await db.query("update public.profiles set is_active = true, role = 'owner' where id = $1", [userId])
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId])
    await db.query('set role authenticated')

    const dayResult = await db.query('select id, status from public.start_business_day($1::date, 500)', [businessDate])
    const dayId = dayResult.rows[0].id
    assert.equal(dayResult.rows[0].status, 'open')

    const orderResult = await db.query(
      `select id, total_amount, payment_status, customer_name from public.create_order_with_items(
        $1, $2::timestamptz, null,
        '[{"item_name":"Coffee","quantity":2,"unit_price":50.25}]'::jsonb, 'Asha'
      )`, [dayId, orderTimestamp],
    )
    const order = orderResult.rows[0]
    assert.equal(String(order.total_amount), '100.50')
    assert.equal(order.payment_status, 'unpaid')
    assert.equal(order.customer_name, 'Asha')

    const splitRows = await db.query("select public.record_split_payment($1, 60.25, 40.25, 'Counter split') as rows", [order.id])
    assert.equal(splitRows.rows[0].rows.length, 2)
    assert.equal(splitRows.rows[0].rows[0].method, 'cash')
    assert.equal(splitRows.rows[0].rows[1].method, 'online')
    assert.equal(String(splitRows.rows[0].rows[0].amount), '60.25')
    assert.equal(String(splitRows.rows[0].rows[1].amount), '40.25')
    const partial = await db.query('select payment_status from public.orders where id = $1', [order.id])
    assert.equal(partial.rows[0].payment_status, 'paid')
    await assert.rejects(() => db.query("select public.record_split_payment($1, 0.01, 0, 'Must fail')", [order.id]), /outstanding order balance/i)
    const paymentCount = await db.query('select count(*)::int as count from public.payments where order_id = $1', [order.id])
    assert.equal(paymentCount.rows[0].count, 2)
    await assert.rejects(() => db.query('select public.delete_unpaid_order($1)', [order.id]), /orders with payments cannot be deleted/i)

    const unpaidOrder = await db.query(
      `select id, customer_name from public.create_order_with_items(
        $1, $2::timestamptz, null,
        '[{"item_name":"Tea","quantity":1,"unit_price":25}]'::jsonb, 'Walk-in'
      )`, [dayId, orderTimestamp],
    )
    assert.equal(unpaidOrder.rows[0].customer_name, 'Walk-in')
    await db.query('select public.delete_unpaid_order($1)', [unpaidOrder.rows[0].id])
    const deletedOrder = await db.query('select id from public.orders where id = $1', [unpaidOrder.rows[0].id])
    assert.equal(deletedOrder.rows.length, 0)
    const deletedItems = await db.query('select id from public.order_items where order_id = $1', [unpaidOrder.rows[0].id])
    assert.equal(deletedItems.rows.length, 0)

    const cashExpense = await db.query(`insert into public.expenses(business_day_id,title,category,amount,method,expense_date) values ($1,'Beans','Raw Materials',10,'cash',$2::date + time '15:00' at time zone 'Asia/Kathmandu') returning id`, [dayId, businessDate])
    await db.query(`insert into public.expenses(business_day_id,title,category,amount,method,expense_date) values ($1,'Wifi','Miscellaneous',5,'online',$2::date + time '16:00' at time zone 'Asia/Kathmandu')`, [dayId, businessDate])

    const closed = await db.query('select id, status, expected_closing_cash, cash_difference from public.close_business_day($1, 150)', [dayId])
    assert.equal(closed.rows[0].status, 'closed')
    assert.equal(String(closed.rows[0].expected_closing_cash), '550.25')
    assert.equal(String(closed.rows[0].cash_difference), '-400.25')
    const nextDay = await db.query('select business_date, status, opening_cash from public.business_days where business_date = $1::date', [nextDate])
    assert.equal(nextDay.rows[0].status, 'open')
    assert.equal(String(nextDay.rows[0].opening_cash), '150.00')
    await assert.rejects(() => db.query(`insert into public.expenses(business_day_id,title,category,amount,method) values ($1,'Late','Miscellaneous',1,'cash')`, [dayId]), /closed/i)

    await db.query("select public.record_financial_adjustment($1, 'sale', 10, 'Missed sale entry', $2, null)", [dayId, order.id])
    await db.query("select public.record_financial_adjustment($1, 'refund', -1, 'Refund correction', $2, null)", [dayId, order.id])
    await db.query("select public.record_financial_adjustment($1, 'expense', -2, 'Supplier credit', null, $2)", [dayId, cashExpense.rows[0].id])
    await db.query("select public.record_financial_adjustment($1, 'cash', -3, 'Cash count correction', null, null)", [dayId])
    const adjusted = await db.query('select total_sales,total_expenses,profit,expected_closing_cash,cash_difference from public.business_day_summary where id=$1', [dayId])
    assert.equal(String(adjusted.rows[0].total_sales), '109.50')
    assert.equal(String(adjusted.rows[0].total_expenses), '13.00')
    assert.equal(String(adjusted.rows[0].profit), '96.50')
    assert.equal(String(adjusted.rows[0].expected_closing_cash), '549.25')
    assert.equal(String(adjusted.rows[0].cash_difference), '-399.25')
  } finally {
    await db.close()
  }
})
