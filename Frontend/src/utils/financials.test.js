import test from 'node:test'
import assert from 'node:assert/strict'
import { expectedClosingCash, paymentBreakdown, recognizedProfit } from './financials.js'

test('split cash and online payments reconcile to the order once', () => {
  const result = paymentBreakdown(1000, [
    { method: 'cash', amount: '600.00' },
    { method: 'online', amount: '400.00' },
  ])
  assert.deepEqual(result, { total: 1000, cash: 600, online: 400, paid: 1000, outstanding: 0, status: 'paid' })
})

test('partial payments leave the correct balance and status', () => {
  const result = paymentBreakdown('1000.00', [{ method: 'cash', amount: '225.25' }])
  assert.equal(result.outstanding, 774.75)
  assert.equal(result.status, 'partially_paid')
})

test('unpaid orders have a full outstanding balance', () => {
  const result = paymentBreakdown(80.5)
  assert.equal(result.outstanding, 80.5)
  assert.equal(result.status, 'unpaid')
})

test('a zero-total order has no outstanding balance', () => {
  const result = paymentBreakdown(0)
  assert.equal(result.outstanding, 0)
  assert.equal(result.status, 'paid')
})

test('expected closing cash includes receipts and excludes online activity', () => {
  assert.equal(expectedClosingCash(500, 300.25, 100.1), 700.15)
})

test('profit is recognized sales less recognized expenses', () => {
  assert.equal(recognizedProfit(1250.5, 250.25), 1000.25)
})
