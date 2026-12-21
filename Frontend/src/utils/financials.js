const cents = (value) => Math.round((Number(value) + Number.EPSILON) * 100)
const amount = (minorUnits) => Number((minorUnits / 100).toFixed(2))

export function paymentBreakdown(orderTotal, payments = []) {
  const total = cents(orderTotal)
  const cashCents = payments.filter((payment) => payment.method === 'cash').reduce((sum, payment) => sum + cents(payment.amount), 0)
  const onlineCents = payments.filter((payment) => payment.method === 'online').reduce((sum, payment) => sum + cents(payment.amount), 0)
  const paidCents = cashCents + onlineCents
  const outstandingCents = Math.max(0, total - paidCents)
  return {
    total: amount(total),
    cash: amount(cashCents),
    online: amount(onlineCents),
    paid: amount(paidCents),
    outstanding: amount(outstandingCents),
    status: outstandingCents === 0 ? 'paid' : paidCents === 0 ? 'unpaid' : 'partially_paid',
  }
}

export function expectedClosingCash(openingCash, cashReceived, cashExpenses) {
  return amount(cents(openingCash) + cents(cashReceived) - cents(cashExpenses))
}

export function recognizedProfit(recognizedSales, recognizedExpenses) {
  return amount(cents(recognizedSales) - cents(recognizedExpenses))
}
