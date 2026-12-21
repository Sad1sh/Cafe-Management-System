-- Add atomic split payments to a project where the cafe core migration is applied.
-- Inserts both cash and online transaction rows in one PostgreSQL transaction.
create or replace function public.record_split_payment(
  p_order_id uuid,
  p_cash_amount numeric,
  p_online_amount numeric,
  p_note text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  parent_order public.orders;
  cash_value numeric(14,2) := round(coalesce(p_cash_amount, 0), 2);
  online_value numeric(14,2) := round(coalesce(p_online_amount, 0), 2);
  already_paid numeric(14,2);
  recorded jsonb := '[]'::jsonb;
  inserted_payment public.payments;
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  if cash_value < 0 or online_value < 0 then raise exception 'Split payment amounts cannot be negative'; end if;
  if cash_value + online_value <= 0 then raise exception 'Enter a positive cash or online amount'; end if;

  select * into parent_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order does not exist'; end if;
  if parent_order.status <> 'active' then raise exception 'Cancelled orders cannot receive payments'; end if;
  perform private.require_open_business_day(parent_order.business_day_id);
  if (now() at time zone 'Asia/Kathmandu')::date <>
     (select business_date from public.business_days where id = parent_order.business_day_id) then
    raise exception 'Payments can only be recorded on the current open business date';
  end if;

  select coalesce(sum(amount), 0)::numeric(14,2) into already_paid
  from public.payments where order_id = p_order_id;
  if already_paid + cash_value + online_value > parent_order.total_amount then
    raise exception 'Split payment exceeds the outstanding order balance';
  end if;

  if cash_value > 0 then
    insert into public.payments(order_id, business_day_id, method, amount, paid_at, note, created_by)
    values (p_order_id, parent_order.business_day_id, 'cash', cash_value, now(), nullif(trim(p_note), ''), auth.uid())
    returning * into inserted_payment;
    recorded := recorded || jsonb_build_array(to_jsonb(inserted_payment));
  end if;
  if online_value > 0 then
    insert into public.payments(order_id, business_day_id, method, amount, paid_at, note, created_by)
    values (p_order_id, parent_order.business_day_id, 'online', online_value, now(), nullif(trim(p_note), ''), auth.uid())
    returning * into inserted_payment;
    recorded := recorded || jsonb_build_array(to_jsonb(inserted_payment));
  end if;
  return recorded;
end;
$$;

revoke all on function public.record_split_payment(uuid, numeric, numeric, text) from public, anon;
grant execute on function public.record_split_payment(uuid, numeric, numeric, text) to authenticated;
