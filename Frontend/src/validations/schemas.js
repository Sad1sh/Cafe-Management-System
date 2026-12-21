import { z } from 'zod'

const itemSchema = z.object({
  item_name: z.string().trim().min(1, 'Enter an item name.'),
  description: z.string().optional(),
  quantity: z.coerce.number().int().positive('Quantity must be a whole number above zero.'),
  unit_price: z.coerce.number().min(0, 'Price cannot be negative.'),
})

export const orderSchema = z.object({
  customer_name: z.string().trim().min(1, 'Enter a customer name or use Walk-in.'),
  notes: z.string().optional(),
  ordered_at: z.string().min(1, 'Choose the order date and time.'),
  items: z.array(itemSchema).min(1, 'Add at least one order item.'),
})

export const expenseSchema = z.object({
  title: z.string().trim().min(1, 'Enter an expense title.'),
  description: z.string().optional(),
  category: z.string().trim().min(1, 'Choose an expense category.'),
  amount: z.coerce.number().positive('Amount must be greater than zero.'),
  method: z.enum(['cash', 'online']),
  expense_date: z.string().min(1, 'Choose an expense date.'),
})

export const employeeSchema = z.object({
  full_name: z.string().trim().min(1, 'Enter the employee name.'),
  contact_number: z.string().optional(),
  address: z.string().optional(),
  position: z.string().trim().min(1, 'Enter a job position.'),
  joining_date: z.string().min(1, 'Choose a joining date.'),
  employment_status: z.enum(['active', 'inactive']),
})

export const paymentSchema = z.object({
  amount: z.coerce.number().positive('Payment must be greater than zero.'),
  note: z.string().optional(),
})

export const splitPaymentSchema = z.object({
  cash_amount: z.coerce.number().min(0, 'Cash cannot be negative.'),
  online_amount: z.coerce.number().min(0, 'Online cannot be negative.'),
}).refine((value) => value.cash_amount + value.online_amount > 0, {
  message: 'Enter a positive amount for cash, online, or both.',
  path: ['online_amount'],
})

export const adjustmentSchema = z.object({
  business_day_id: z.string().min(1, 'Choose a closed business day.'),
  adjustment_type: z.enum(['sale', 'expense', 'cash', 'refund']),
  amount: z.coerce.number().refine((value) => value !== 0, 'Adjustment amount cannot be zero.'),
  reason: z.string().trim().min(5, 'Explain the correction (at least five characters).'),
  order_id: z.string().optional(),
  expense_id: z.string().optional(),
}).superRefine((value, context) => {
  if (['sale', 'refund'].includes(value.adjustment_type) && !value.order_id) {
    context.addIssue({ code: 'custom', path: ['order_id'], message: 'Select the affected order.' })
  }
  if (value.adjustment_type === 'expense' && !value.expense_id) {
    context.addIssue({ code: 'custom', path: ['expense_id'], message: 'Select the affected expense.' })
  }
  if (value.adjustment_type === 'refund' && value.amount >= 0) {
    context.addIssue({ code: 'custom', path: ['amount'], message: 'Refund adjustments must be negative.' })
  }
})
