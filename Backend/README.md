# Backend (Supabase)

There is no separate Node server: Supabase provides PostgreSQL, Auth, RLS, and the transactional database functions used by the React client.

## First-time setup

1. In Supabase **Authentication → Settings**, turn off public sign-ups. Create/invite the cafe's first owner account from **Authentication → Users**. The first owner must be an email that can sign in.
2. Open **SQL Editor** and run the complete file `supabase/migrations/202612210001_cafe_core.sql` once. It creates the normalized schema, RLS, profile trigger, audit records, day workflow RPCs, and atomic order create/edit RPCs.
	- If the core schema was already applied, do not rerun it. Apply the incremental migrations `202612210002_split_payment.sql`, `202612210003_safe_order_delete.sql`, and `202612210004_order_customer_name.sql` to add split payments, protected unpaid-order deletion, and the customer-name field/RPCs.
3. Open `supabase/setup/activate_first_owner.sql`, replace `REPLACE_WITH_OWNER_EMAIL` with the exact first owner's email, and run it once in the SQL Editor. It refuses to run if an active owner already exists. New Auth users remain inactive until an owner activates them.
4. In the frontend, sign in with that Supabase account. The frontend must use only the publishable/anon key.

To add staff, invite/create the account in Supabase Auth, replace `REPLACE_WITH_STAFF_EMAIL` in `supabase/setup/activate_staff_user.sql`, and run it in SQL Editor. This script requires an active owner and grants the staff role. Do not enable public self-registration.

Do not run the migration repeatedly on a populated database: this initial migration is deliberately for a new project and defines types/tables without idempotent drops. Back up data before any future migration or schema change.

## Data/security model

- Every cafe table has Row Level Security. Records are hidden unless the authenticated user has an explicitly active profile.
- Business-day creation and close/next-day creation run through database functions. The close function locks the day, snapshots financial totals, records the counted-cash difference, closes it, and creates the next day in the same transaction.
- Order line subtotals and order totals are calculated in PostgreSQL. Payment inserts lock the order and reject amounts greater than its outstanding balance.
- Split payments create separate cash and online transaction rows atomically; the database checks their combined total against the outstanding order balance.
- Unpaid orders on an open day can be deleted through a guarded database function. Orders with any payment or adjustment reference cannot be deleted, preserving financial history.
- Sales are recognized once from active order totals. Collected cash/online payments are reported separately. Profit is recognized sales less expenses.
- Expected physical cash is opening cash + cash receipts − cash expenses. Online payments and expenses do not change physical cash. This uses the standard cash-reconciliation sign convention, correcting the minus sign on cash receipts in the original specification.
- Closed-day transactions are read-only to normal operations. Owners/managers can append immutable sale, refund, expense, or cash adjustments with a reason and source reference; reports recompute those historical totals from the adjustment ledger. Adjustments never overwrite the original transaction or counted closing cash. A full day-reopening workflow is not implemented.

## Validation boundary

The SQL has been run through an in-memory PostgreSQL integration test for schema creation, order/payment limits, atomic close/next-day carry-forward, closed-day guards, and audited corrections. The configured live project now accepts the active profile and read-only queries across the app pages. Live financial writes/day-close have not been tested to avoid creating fake business records. Use a controlled non-production record set to verify writes and closing before entering live cafe data.