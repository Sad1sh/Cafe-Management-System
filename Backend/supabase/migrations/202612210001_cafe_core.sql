-- Cafe Management System: normalized core schema, audit, business-day workflow, and RLS.
-- Apply once to a new Supabase project using the SQL Editor or Supabase CLI.
begin;

create schema if not exists private;

create type public.profile_role as enum ('owner', 'manager', 'staff');
create type public.business_day_status as enum ('open', 'closed');
create type public.payment_method as enum ('cash', 'online');
create type public.attendance_status as enum ('present', 'on_leave', 'absent');
create type public.order_status as enum ('active', 'cancelled');

create sequence public.order_number_seq;
create sequence public.expense_number_seq;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  role public.profile_role not null default 'staff',
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_days (
  id uuid primary key default gen_random_uuid(),
  business_date date not null unique,
  status public.business_day_status not null default 'open',
  opening_cash numeric(14,2) not null check (opening_cash >= 0),
  total_sales numeric(14,2),
  cash_received numeric(14,2),
  online_received numeric(14,2),
  cash_expenses numeric(14,2),
  online_expenses numeric(14,2),
  total_expenses numeric(14,2),
  profit numeric(14,2),
  expected_closing_cash numeric(14,2),
  actual_closing_cash numeric(14,2),
  cash_difference numeric(14,2),
  closed_at timestamptz,
  closed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'open' and closed_at is null and actual_closing_cash is null)
      or (status = 'closed' and closed_at is not null and actual_closing_cash is not null))
);
create unique index business_days_one_open_idx on public.business_days ((status)) where status = 'open';

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('ORD-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.order_number_seq')::text, 5, '0')),
  business_day_id uuid not null references public.business_days(id) on delete restrict,
  ordered_at timestamptz not null default now(),
  notes text,
  status public.order_status not null default 'active',
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  payment_status text not null default 'unpaid' check (payment_status in ('paid', 'partially_paid', 'unpaid')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_business_day_idx on public.orders(business_day_id, ordered_at desc);
create index orders_ordered_at_idx on public.orders(ordered_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  item_name text not null check (length(trim(item_name)) > 0),
  description text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  subtotal numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items(order_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  business_day_id uuid not null references public.business_days(id) on delete restrict,
  method public.payment_method not null,
  amount numeric(14,2) not null check (amount > 0),
  paid_at timestamptz not null default now(),
  note text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on public.payments(order_id, paid_at desc);
create index payments_day_method_idx on public.payments(business_day_id, method);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_number text not null unique default ('EXP-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.expense_number_seq')::text, 5, '0')),
  business_day_id uuid not null references public.business_days(id) on delete restrict,
  title text not null check (length(trim(title)) > 0),
  description text,
  category text not null check (length(trim(category)) > 0),
  amount numeric(14,2) not null check (amount > 0),
  method public.payment_method not null,
  expense_date timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_day_idx on public.expenses(business_day_id, expense_date desc);
create index expenses_category_idx on public.expenses(category);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_number text not null unique default ('EMP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  full_name text not null check (length(trim(full_name)) > 0),
  contact_number text,
  address text,
  position text not null check (length(trim(position)) > 0),
  joining_date date not null default current_date,
  employment_status text not null default 'active' check (employment_status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index employees_status_idx on public.employees(employment_status, full_name);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  business_day_id uuid not null references public.business_days(id) on delete restrict,
  attendance_date date not null,
  status public.attendance_status not null,
  check_in timestamptz,
  check_out timestamptz,
  note text,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(employee_id, attendance_date),
  check ((check_in is null or check_out is null or check_out >= check_in)),
  check (status = 'present' or (check_in is null and check_out is null))
);
create index attendance_day_idx on public.attendance(business_day_id, status);
create index attendance_date_idx on public.attendance(attendance_date, employee_id);

create table public.financial_adjustments (
  id uuid primary key default gen_random_uuid(),
  business_day_id uuid not null references public.business_days(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  expense_id uuid references public.expenses(id) on delete restrict,
  adjustment_type text not null check (adjustment_type in ('sale', 'expense', 'cash', 'refund')),
  amount numeric(14,2) not null check (amount <> 0),
  reason text not null check (length(trim(reason)) > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (num_nonnulls(order_id, expense_id) <= 1),
  check ((adjustment_type = 'refund' and amount < 0) or adjustment_type <> 'refund')
);
create index financial_adjustments_day_idx on public.financial_adjustments(business_day_id, created_at desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE', 'CLOSE_DAY')),
  actor_id uuid references public.profiles(id) on delete set null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_record_idx on public.audit_logs(table_name, record_id, created_at desc);

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, email, full_name, role, is_active)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 'staff', false)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_auth_user();

create or replace function private.is_active_cafe_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active);
$$;
create or replace function private.has_cafe_role(allowed_roles public.profile_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active and p.role = any(allowed_roles));
$$;
revoke all on function private.is_active_cafe_user() from public, anon;
revoke all on function private.has_cafe_role(public.profile_role[]) from public, anon;
grant execute on function private.is_active_cafe_user() to authenticated;
grant execute on function private.has_cafe_role(public.profile_role[]) to authenticated;

create or replace function private.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  old_json jsonb;
  new_json jsonb;
  row_id text;
begin
  if tg_op <> 'INSERT' then old_json := to_jsonb(old); row_id := old.id::text; end if;
  if tg_op <> 'DELETE' then new_json := to_jsonb(new); row_id := new.id::text; end if;
  insert into public.audit_logs(table_name, record_id, action, actor_id, old_data, new_data)
  values (tg_table_name, row_id, tg_op, auth.uid(), old_json, new_json);
  return coalesce(new, old);
end;
$$;

create or replace function private.require_open_business_day(day_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare day_status public.business_day_status;
begin
  select status into day_status from public.business_days where id = day_id for share;
  if not found then raise exception 'Business day does not exist'; end if;
  if day_status <> 'open' then raise exception 'This business day is closed; normal changes are not allowed'; end if;
end;
$$;

create or replace function private.guard_transaction_day()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target_day uuid; expected_date date;
begin
  if tg_op = 'DELETE' then target_day := old.business_day_id; else target_day := new.business_day_id; end if;
  perform private.require_open_business_day(target_day);
  if tg_op = 'UPDATE' and old.business_day_id <> new.business_day_id then
    raise exception 'Transactions cannot be moved between business days';
  end if;
  if tg_table_name = 'orders' and tg_op <> 'DELETE' then
    select business_date into expected_date from public.business_days where id = target_day;
    if (new.ordered_at at time zone 'Asia/Kathmandu')::date <> expected_date then
      raise exception 'Order timestamp must match its business date in Nepal time';
    end if;
    if tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled'
       and exists (select 1 from public.payments where order_id = old.id) then
      raise exception 'Orders with payments cannot be cancelled; record an authorized adjustment instead';
    end if;
  elsif tg_table_name = 'expenses' and tg_op <> 'DELETE' then
    select business_date into expected_date from public.business_days where id = target_day;
    if (new.expense_date at time zone 'Asia/Kathmandu')::date <> expected_date then
      raise exception 'Expense timestamp must match its business date in Nepal time';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function private.guard_order_item_day()
returns trigger language plpgsql security definer set search_path = '' as $$
declare parent_order uuid; target_day uuid;
begin
  if tg_op = 'DELETE' then parent_order := old.order_id; else parent_order := new.order_id; end if;
  select business_day_id into target_day from public.orders where id = parent_order for update;
  if not found then raise exception 'Order does not exist'; end if;
  perform private.require_open_business_day(target_day);
  if tg_op = 'UPDATE' and old.order_id <> new.order_id then
    raise exception 'Order items cannot be moved between orders';
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function private.initialize_order()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_open_business_day(new.business_day_id);
  if (new.ordered_at at time zone 'Asia/Kathmandu')::date <> (select business_date from public.business_days where id = new.business_day_id) then
    raise exception 'Order timestamp must match its business date in Nepal time';
  end if;
  new.total_amount := 0;
  new.payment_status := 'unpaid';
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;

create or replace function private.protect_order_derived_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.total_amount is distinct from old.total_amount or new.payment_status is distinct from old.payment_status)
      and current_setting('app.allow_order_derived_update', true) is distinct from 'on' then
    raise exception 'Order totals and payment status are calculated by the database';
  end if;
  return new;
end;
$$;

create or replace function private.refresh_order_total(target_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare new_total numeric(14,2); paid_total numeric(14,2);
begin
  select coalesce(sum(subtotal), 0)::numeric(14,2) into new_total from public.order_items where order_id = target_order;
  select coalesce(sum(amount), 0)::numeric(14,2) into paid_total from public.payments where order_id = target_order;
  if new_total < paid_total and current_setting('app.order_item_batch', true) is distinct from 'on' then
    raise exception 'Order total cannot be lower than payments already recorded';
  end if;
  perform set_config('app.allow_order_derived_update', 'on', true);
  update public.orders set total_amount = new_total,
    payment_status = case when paid_total >= new_total then 'paid' when paid_total = 0 then 'unpaid' else 'partially_paid' end
  where id = target_order;
  perform set_config('app.allow_order_derived_update', 'off', true);
end;
$$;
create or replace function private.after_order_item_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_order_total(coalesce(new.order_id, old.order_id));
  return coalesce(new, old);
end;
$$;

create or replace function private.validate_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare parent_day uuid; parent_status public.order_status; current_total numeric(14,2); already_paid numeric(14,2);
begin
  if tg_op = 'UPDATE' and (new.order_id <> old.order_id or new.business_day_id <> old.business_day_id) then
    raise exception 'Payment order and business day cannot be changed';
  end if;
  select business_day_id, status, total_amount into parent_day, parent_status, current_total
    from public.orders where id = new.order_id for update;
  if not found then raise exception 'Order does not exist'; end if;
  if parent_status <> 'active' then raise exception 'Cancelled orders cannot receive payments'; end if;
  if new.business_day_id <> parent_day then raise exception 'Payment and order must belong to the same business day'; end if;
  perform private.require_open_business_day(parent_day);
  if (new.paid_at at time zone 'Asia/Kathmandu')::date <> (select business_date from public.business_days where id = parent_day) then
    raise exception 'Payment timestamp must match the order business date in Nepal time';
  end if;
  if tg_op = 'UPDATE' then
    select coalesce(sum(amount), 0) into already_paid from public.payments where order_id = new.order_id and id <> old.id;
  else
    select coalesce(sum(amount), 0) into already_paid from public.payments where order_id = new.order_id;
  end if;
  if already_paid + new.amount > current_total then raise exception 'Payment exceeds the outstanding order balance'; end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
create or replace function private.after_payment_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_order_total(coalesce(new.order_id, old.order_id));
  return coalesce(new, old);
end;
$$;

create or replace function private.guard_attendance()
returns trigger language plpgsql security definer set search_path = '' as $$
declare day_date date;
begin
  if tg_op = 'DELETE' then
    perform private.require_open_business_day(old.business_day_id);
    return old;
  end if;
  perform private.require_open_business_day(new.business_day_id);
  select business_date into day_date from public.business_days where id = new.business_day_id;
  if new.attendance_date <> day_date then raise exception 'Attendance date must match its business day'; end if;
  if new.status = 'present' and new.check_in is null then new.check_in := now(); end if;
  if new.check_out is not null and new.check_in is null then raise exception 'Check-out requires a check-in'; end if;
  if new.check_out is not null and new.check_out < new.check_in then raise exception 'Check-out cannot be before check-in'; end if;
  new.recorded_by := coalesce(new.recorded_by, auth.uid());
  return new;
end;
$$;

create or replace function public.create_order_with_items(
  p_business_day_id uuid, p_ordered_at timestamptz, p_notes text, p_items jsonb
)
returns public.orders language plpgsql security definer set search_path = '' as $$
declare created_order public.orders;
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'An order needs at least one item'; end if;
  perform private.require_open_business_day(p_business_day_id);
  insert into public.orders(business_day_id, ordered_at, notes, created_by)
  values (p_business_day_id, coalesce(p_ordered_at, now()), nullif(trim(p_notes), ''), auth.uid())
  returning * into created_order;
  insert into public.order_items(order_id, item_name, description, quantity, unit_price)
  select created_order.id, trim(item_name), nullif(trim(description), ''), quantity, unit_price
  from jsonb_to_recordset(p_items) as item(item_name text, description text, quantity integer, unit_price numeric);
  if not exists (select 1 from public.order_items where order_id = created_order.id) then
    raise exception 'An order needs at least one valid item';
  end if;
  select * into created_order from public.orders where id = created_order.id;
  return created_order;
end;
$$;

create or replace function public.update_order_with_items(
  p_order_id uuid, p_ordered_at timestamptz, p_notes text, p_items jsonb
)
returns public.orders language plpgsql security definer set search_path = '' as $$
declare existing_order public.orders; new_total numeric(14,2); paid_total numeric(14,2);
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'An order needs at least one item'; end if;
  select * into existing_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order does not exist'; end if;
  perform private.require_open_business_day(existing_order.business_day_id);
  if existing_order.status <> 'active' then raise exception 'Cancelled orders cannot be edited'; end if;
  select coalesce(sum(round(quantity * unit_price, 2)), 0)::numeric(14,2) into new_total
  from jsonb_to_recordset(p_items) as item(item_name text, description text, quantity integer, unit_price numeric);
  select coalesce(sum(amount), 0)::numeric(14,2) into paid_total from public.payments where order_id = p_order_id;
  if new_total < paid_total then raise exception 'Updated total cannot be lower than payments already recorded'; end if;
  perform set_config('app.order_item_batch', 'on', true);
  delete from public.order_items where order_id = p_order_id;
  insert into public.order_items(order_id, item_name, description, quantity, unit_price)
  select p_order_id, trim(item_name), nullif(trim(description), ''), quantity, unit_price
  from jsonb_to_recordset(p_items) as item(item_name text, description text, quantity integer, unit_price numeric);
  perform set_config('app.order_item_batch', 'off', true);
  perform private.refresh_order_total(p_order_id);
  update public.orders set ordered_at = coalesce(p_ordered_at, ordered_at), notes = nullif(trim(p_notes), '')
  where id = p_order_id;
  select * into existing_order from public.orders where id = p_order_id;
  return existing_order;
end;
$$;

create or replace function public.start_business_day(p_business_date date, p_opening_cash numeric default null)
returns public.business_days language plpgsql security definer set search_path = '' as $$
declare
  existing public.business_days;
  prior_day public.business_days;
  opening_value numeric(14,2);
  active_count integer;
  inserted public.business_days;
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  if p_business_date <> (now() at time zone 'Asia/Kathmandu')::date then
    raise exception 'A new business day must use the current date in Nepal time';
  end if;
  select * into existing from public.business_days where business_date = p_business_date;
  if found then
    if existing.status <> 'open' then raise exception 'This business date is already closed'; end if;
    return existing;
  end if;
  select count(*) into active_count from public.business_days where status = 'open';
  if active_count > 0 then raise exception 'Close the current open business day before starting another'; end if;
  select * into prior_day from public.business_days where status = 'closed' order by business_date desc limit 1;
  if found then
    if p_opening_cash is not null and round(p_opening_cash, 2) <> prior_day.actual_closing_cash then
      raise exception 'Opening cash must carry forward the previous actual closing cash';
    end if;
    opening_value := prior_day.actual_closing_cash;
  else
    if p_opening_cash is null or p_opening_cash < 0 then raise exception 'Enter a non-negative opening balance for the first business day'; end if;
    opening_value := round(p_opening_cash, 2);
  end if;
  insert into public.business_days(business_date, opening_cash) values (p_business_date, opening_value) returning * into inserted;
  return inserted;
end;
$$;

create or replace function public.close_business_day(p_business_day_id uuid, p_actual_closing_cash numeric)
returns public.business_days language plpgsql security definer set search_path = '' as $$
declare
  day_row public.business_days;
  sales_total numeric(14,2);
  cash_total numeric(14,2);
  online_total numeric(14,2);
  cash_expense_total numeric(14,2);
  online_expense_total numeric(14,2);
  expense_total numeric(14,2);
  expected_cash numeric(14,2);
  updated_day public.business_days;
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  if p_actual_closing_cash is null or p_actual_closing_cash < 0 then raise exception 'Enter a non-negative actual cash count'; end if;
  select * into day_row from public.business_days where id = p_business_day_id for update;
  if not found then raise exception 'Business day does not exist'; end if;
  if day_row.status <> 'open' then raise exception 'Business day has already been closed'; end if;

  select coalesce(sum(total_amount), 0)::numeric(14,2) into sales_total from public.orders
    where business_day_id = p_business_day_id and status = 'active';
  select coalesce(sum(amount) filter (where method = 'cash'), 0)::numeric(14,2),
         coalesce(sum(amount) filter (where method = 'online'), 0)::numeric(14,2)
    into cash_total, online_total from public.payments where business_day_id = p_business_day_id;
  select coalesce(sum(amount) filter (where method = 'cash'), 0)::numeric(14,2),
         coalesce(sum(amount) filter (where method = 'online'), 0)::numeric(14,2)
    into cash_expense_total, online_expense_total from public.expenses where business_day_id = p_business_day_id;
  expense_total := cash_expense_total + online_expense_total;
  -- Physical cash increases with receipts and decreases with cash-paid expenses.
  expected_cash := day_row.opening_cash + cash_total - cash_expense_total;

  update public.business_days set status = 'closed', closed_at = now(), closed_by = auth.uid(),
    total_sales = sales_total, cash_received = cash_total, online_received = online_total,
    cash_expenses = cash_expense_total, online_expenses = online_expense_total,
    total_expenses = expense_total, profit = sales_total - expense_total,
    expected_closing_cash = expected_cash, actual_closing_cash = round(p_actual_closing_cash, 2),
    cash_difference = round(p_actual_closing_cash, 2) - expected_cash
  where id = p_business_day_id returning * into updated_day;

  insert into public.audit_logs(table_name, record_id, action, actor_id, old_data, new_data)
  values ('business_days', p_business_day_id::text, 'CLOSE_DAY', auth.uid(), to_jsonb(day_row), to_jsonb(updated_day));

  insert into public.business_days(business_date, opening_cash)
    values (day_row.business_date + 1, round(p_actual_closing_cash, 2));
  return updated_day;
end;
$$;

create or replace function public.record_financial_adjustment(
  p_business_day_id uuid,
  p_adjustment_type text,
  p_amount numeric,
  p_reason text,
  p_order_id uuid default null,
  p_expense_id uuid default null
)
returns public.financial_adjustments language plpgsql security definer set search_path = '' as $$
declare day_status public.business_day_status; related_day uuid; result public.financial_adjustments;
begin
  if not private.has_cafe_role(array['owner','manager']::public.profile_role[]) then
    raise exception 'Only an active owner or manager may record financial adjustments';
  end if;
  if p_adjustment_type not in ('sale', 'expense', 'cash', 'refund') then raise exception 'Unsupported adjustment type'; end if;
  if p_amount is null or p_amount = 0 then raise exception 'Adjustment amount must not be zero'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'An adjustment reason is required'; end if;
  if p_adjustment_type = 'refund' and p_amount >= 0 then raise exception 'Refund adjustment amounts must be negative'; end if;
  if num_nonnulls(p_order_id, p_expense_id) > 1 then raise exception 'An adjustment can reference at most one transaction'; end if;

  select status into day_status from public.business_days where id = p_business_day_id for update;
  if not found then raise exception 'Business day does not exist'; end if;
  if day_status <> 'closed' then raise exception 'Adjustments are only for closed business days'; end if;

  if p_adjustment_type in ('sale', 'refund') then
    if p_order_id is null or p_expense_id is not null then raise exception 'Sale and refund adjustments must reference an order'; end if;
    select business_day_id into related_day from public.orders where id = p_order_id;
    if not found or related_day <> p_business_day_id then raise exception 'Referenced order does not belong to this business day'; end if;
  elsif p_adjustment_type = 'expense' then
    if p_expense_id is null or p_order_id is not null then raise exception 'Expense adjustments must reference an expense'; end if;
    select business_day_id into related_day from public.expenses where id = p_expense_id;
    if not found or related_day <> p_business_day_id then raise exception 'Referenced expense does not belong to this business day'; end if;
  elsif p_order_id is not null or p_expense_id is not null then
    raise exception 'Cash adjustments are not linked to an order or expense';
  end if;

  insert into public.financial_adjustments(business_day_id, order_id, expense_id, adjustment_type, amount, reason, created_by)
  values (p_business_day_id, p_order_id, p_expense_id, p_adjustment_type, round(p_amount, 2), trim(p_reason), auth.uid())
  returning * into result;
  return result;
end;
$$;

create or replace view public.business_day_summary with (security_invoker = true) as
select bd.id, bd.business_date, bd.status, bd.opening_cash,
       (coalesce(s.sales, 0) + coalesce(a.sale_adjustments, 0) + coalesce(a.refund_adjustments, 0))::numeric(14,2) as total_sales,
       coalesce(p.cash_received, 0)::numeric(14,2) as cash_received,
       coalesce(p.online_received, 0)::numeric(14,2) as online_received,
       (coalesce(e.cash_expenses, 0) + coalesce(a.cash_expense_adjustments, 0))::numeric(14,2) as cash_expenses,
       (coalesce(e.online_expenses, 0) + coalesce(a.online_expense_adjustments, 0))::numeric(14,2) as online_expenses,
       (coalesce(e.total_expenses, 0) + coalesce(a.expense_adjustments, 0))::numeric(14,2) as total_expenses,
       ((coalesce(s.sales, 0) + coalesce(a.sale_adjustments, 0) + coalesce(a.refund_adjustments, 0))
         - (coalesce(e.total_expenses, 0) + coalesce(a.expense_adjustments, 0)))::numeric(14,2) as profit,
       (bd.opening_cash + coalesce(p.cash_received, 0) - coalesce(e.cash_expenses, 0)
         - coalesce(a.cash_expense_adjustments, 0) + coalesce(a.cash_adjustments, 0))::numeric(14,2) as expected_closing_cash,
       bd.actual_closing_cash,
       case when bd.status = 'closed' then (bd.actual_closing_cash -
         (bd.opening_cash + coalesce(p.cash_received, 0) - coalesce(e.cash_expenses, 0)
          - coalesce(a.cash_expense_adjustments, 0) + coalesce(a.cash_adjustments, 0)))::numeric(14,2) else null end as cash_difference,
       coalesce(s.order_count, 0)::integer as order_count,
       coalesce(s.paid_count, 0)::integer as paid_orders,
       coalesce(s.partial_count, 0)::integer as partially_paid_orders,
       coalesce(s.unpaid_count, 0)::integer as unpaid_orders,
       coalesce(att.present_count, 0)::integer as employees_present,
       coalesce(att.leave_count, 0)::integer as employees_on_leave
from public.business_days bd
left join lateral (
  select sum(o.total_amount) filter (where o.status = 'active') as sales,
         count(*) filter (where o.status = 'active') as order_count,
         count(*) filter (where o.status = 'active' and o.payment_status = 'paid') as paid_count,
         count(*) filter (where o.status = 'active' and o.payment_status = 'partially_paid') as partial_count,
         count(*) filter (where o.status = 'active' and o.payment_status = 'unpaid') as unpaid_count
  from public.orders o where o.business_day_id = bd.id
) s on true
left join lateral (
  select sum(amount) filter (where method = 'cash') as cash_received,
         sum(amount) filter (where method = 'online') as online_received
  from public.payments p where p.business_day_id = bd.id
) p on true
left join lateral (
  select sum(amount) filter (where method = 'cash') as cash_expenses,
         sum(amount) filter (where method = 'online') as online_expenses,
         sum(amount) as total_expenses
  from public.expenses e where e.business_day_id = bd.id
) e on true
left join lateral (
  select sum(fa.amount) filter (where fa.adjustment_type = 'sale') as sale_adjustments,
         sum(fa.amount) filter (where fa.adjustment_type = 'refund') as refund_adjustments,
         sum(fa.amount) filter (where fa.adjustment_type = 'expense') as expense_adjustments,
         sum(fa.amount) filter (where fa.adjustment_type = 'cash') as cash_adjustments,
         sum(fa.amount) filter (where fa.adjustment_type = 'expense' and x.method = 'cash') as cash_expense_adjustments,
         sum(fa.amount) filter (where fa.adjustment_type = 'expense' and x.method = 'online') as online_expense_adjustments
  from public.financial_adjustments fa
  left join public.expenses x on x.id = fa.expense_id
  where fa.business_day_id = bd.id
) a on true
left join lateral (
  select count(*) filter (where status = 'present') as present_count,
         count(*) filter (where status = 'on_leave') as leave_count
  from public.attendance a where a.business_day_id = bd.id
) att on true;

-- All writable business data is limited to authenticated users with an explicitly
-- activated cafe profile. The first owner is activated in the one-time setup SQL.
alter table public.profiles enable row level security;
alter table public.business_days enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.employees enable row level security;
alter table public.attendance enable row level security;
alter table public.financial_adjustments enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()) or (private.is_active_cafe_user() and private.has_cafe_role(array['owner','manager']::public.profile_role[])));
create policy profiles_update on public.profiles for update to authenticated using (private.has_cafe_role(array['owner']::public.profile_role[])) with check (private.has_cafe_role(array['owner']::public.profile_role[]));
create policy business_days_select on public.business_days for select to authenticated using (private.is_active_cafe_user());
create policy orders_all on public.orders for all to authenticated using (private.is_active_cafe_user()) with check (private.is_active_cafe_user());
create policy order_items_all on public.order_items for all to authenticated using (private.is_active_cafe_user()) with check (private.is_active_cafe_user());
create policy payments_all on public.payments for all to authenticated using (private.is_active_cafe_user()) with check (private.is_active_cafe_user());
create policy expenses_all on public.expenses for all to authenticated using (private.is_active_cafe_user()) with check (private.is_active_cafe_user());
create policy employees_select on public.employees for select to authenticated using (private.is_active_cafe_user());
create policy employees_insert on public.employees for insert to authenticated with check (private.is_active_cafe_user());
create policy employees_update on public.employees for update to authenticated using (private.is_active_cafe_user()) with check (private.is_active_cafe_user());
create policy attendance_all on public.attendance for all to authenticated using (private.is_active_cafe_user()) with check (private.is_active_cafe_user());
create policy adjustments_select on public.financial_adjustments for select to authenticated using (private.is_active_cafe_user());
create policy audit_logs_select on public.audit_logs for select to authenticated using (private.has_cafe_role(array['owner','manager']::public.profile_role[]));

create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger business_days_touch before update on public.business_days for each row execute function private.touch_updated_at();
create trigger orders_touch before update on public.orders for each row execute function private.touch_updated_at();
create trigger order_items_touch before update on public.order_items for each row execute function private.touch_updated_at();
create trigger payments_touch before update on public.payments for each row execute function private.touch_updated_at();
create trigger expenses_touch before update on public.expenses for each row execute function private.touch_updated_at();
create trigger employees_touch before update on public.employees for each row execute function private.touch_updated_at();
create trigger attendance_touch before update on public.attendance for each row execute function private.touch_updated_at();

create trigger orders_initialize before insert on public.orders for each row execute function private.initialize_order();
create trigger orders_day_guard before update or delete on public.orders for each row execute function private.guard_transaction_day();
create trigger orders_derived_guard before update on public.orders for each row execute function private.protect_order_derived_fields();
create trigger order_items_day_guard before insert or update or delete on public.order_items for each row execute function private.guard_order_item_day();
create trigger order_items_retotal after insert or update or delete on public.order_items for each row execute function private.after_order_item_change();
create trigger payments_validate before insert or update on public.payments for each row execute function private.validate_payment();
create trigger payments_day_guard before delete on public.payments for each row execute function private.guard_transaction_day();
create trigger payments_restate after insert or update or delete on public.payments for each row execute function private.after_payment_change();
create trigger expenses_day_guard before insert or update or delete on public.expenses for each row execute function private.guard_transaction_day();
create trigger attendance_guard before insert or update or delete on public.attendance for each row execute function private.guard_attendance();

create trigger orders_audit after insert or update or delete on public.orders for each row execute function private.audit_row_change();
create trigger payments_audit after insert or update or delete on public.payments for each row execute function private.audit_row_change();
create trigger expenses_audit after insert or update or delete on public.expenses for each row execute function private.audit_row_change();
create trigger employees_audit after insert or update or delete on public.employees for each row execute function private.audit_row_change();
create trigger attendance_audit after insert or update or delete on public.attendance for each row execute function private.audit_row_change();
create trigger adjustments_audit after insert on public.financial_adjustments for each row execute function private.audit_row_change();

-- Grants are narrowed to the authenticated app; RLS still filters every row.
grant usage on schema public to authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active_cafe_user() to authenticated;
grant execute on function private.has_cafe_role(public.profile_role[]) to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.business_days, public.business_day_summary to authenticated;
grant select, insert, update, delete on public.orders, public.order_items, public.payments, public.expenses, public.attendance to authenticated;
grant select, insert, update on public.employees to authenticated;
grant select on public.financial_adjustments to authenticated;
grant select on public.audit_logs to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.start_business_day(date, numeric) to authenticated;
grant execute on function public.close_business_day(uuid, numeric) to authenticated;
grant execute on function public.create_order_with_items(uuid, timestamptz, text, jsonb) to authenticated;
grant execute on function public.update_order_with_items(uuid, timestamptz, text, jsonb) to authenticated;
grant execute on function public.record_financial_adjustment(uuid, text, numeric, text, uuid, uuid) to authenticated;
revoke all on function public.start_business_day(date, numeric) from public, anon;
revoke all on function public.close_business_day(uuid, numeric) from public, anon;
revoke all on function public.create_order_with_items(uuid, timestamptz, text, jsonb) from public, anon;
revoke all on function public.update_order_with_items(uuid, timestamptz, text, jsonb) from public, anon;
revoke all on function public.record_financial_adjustment(uuid, text, numeric, text, uuid, uuid) from public, anon;

commit;
