# Ru House Cafe Management System

The project is organized into separate application areas:

- `Frontend/` — React, Vite, Tailwind CSS, routing, UI, and the Supabase browser client.
- `Backend/` — Supabase-side database migrations and backend documentation. Supabase hosts PostgreSQL and Auth; no separate Node API is planned.

The frontend includes Supabase authentication, protected active-profile access, live dashboard, order/payment, expense, calendar/day close, financial reports with CSV/PDF export, employee registry, and attendance pages. The configured Supabase project currently accepts the active profile and read-only module queries.

## Run the frontend

1. Install Node.js (LTS) and npm.
2. Apply the migration and activate the first owner using [Backend/README.md](Backend/README.md).
	If your core tables already exist, apply the incremental migrations `Backend/supabase/migrations/202612210002_split_payment.sql`, `Backend/supabase/migrations/202612210003_safe_order_delete.sql`, and `Backend/supabase/migrations/202612210004_order_customer_name.sql`; do not rerun the core migration.
3. From the project root, install frontend dependencies with `npm --prefix Frontend install`.
4. Copy `Frontend/.env.example` to `Frontend/.env.local` if it does not already exist. Set the project URL and publishable/anon key there.
5. Start with `npm --prefix Frontend run dev`.

Build with `npm --prefix Frontend run build`; lint with `npm --prefix Frontend run lint`; run unit and in-memory PostgreSQL tests with `npm --prefix Frontend test`.

Create staff accounts in the Supabase dashboard and activate their profiles through an owner-managed process. Keep public registration disabled. Never put a Supabase service-role key in the frontend. Expected cash is computed as opening cash + cash receipts − cash-paid expenses; online transactions do not affect it.

## Deploy to Cloudflare Pages

1. Push this repository to a Git provider connected to Cloudflare Pages.
2. Create a Pages project and set the **Root directory** to `Frontend`.
3. Use Node.js 22 (selected by `Frontend/.nvmrc`), `npm run build` as the build command, and `dist` as the build output directory. The SPA fallback and basic response headers are in `Frontend/public/_redirects` and `Frontend/public/_headers`.
4. Add build environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project. They are browser-visible publishable values; never add a service-role key.
5. In Supabase **Authentication → URL Configuration**, set the production Site URL to the Pages domain and add the production URL to allowed redirect URLs. Keep the local development redirect if needed.
6. Deploy, then smoke-test login, an active owner profile, opening a business day, recording a test order/payment/expense, reports, and logout before entering real business data.

Validation completed: 7 unit/in-memory PostgreSQL tests pass; lint and build pass; the authenticated browser opened all eight routes with no page errors or alerts; live read-only Supabase queries returned. No live business records were created during testing. Controlled live write/day-close tests still need non-production records. Cloudflare deployment has not been performed. True day reopening is not implemented; closed-day corrections use the append-only adjustment ledger. Enter the cafe's actual opening cash before opening its first business day.
