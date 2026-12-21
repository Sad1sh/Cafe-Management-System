-- Add an optional customer label to new and existing orders. Existing records
-- default to Walk-in and new submissions normalize an empty name to Walk-in.
alter table public.orders
  add column if not exists customer_name text not null default 'Walk-in';

create or replace function public.create_order_with_items(
  p_business_day_id uuid, p_ordered_at timestamptz, p_notes text, p_items jsonb,
  p_customer_name text default 'Walk-in'
)
returns public.orders language plpgsql security definer set search_path = '' as $$
declare created_order public.orders;
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'An order needs at least one item'; end if;
  perform private.require_open_business_day(p_business_day_id);
  insert into public.orders(business_day_id, ordered_at, notes, customer_name, created_by)
  values (p_business_day_id, coalesce(p_ordered_at, now()), nullif(trim(p_notes), ''), coalesce(nullif(trim(p_customer_name), ''), 'Walk-in'), auth.uid())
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
  p_order_id uuid, p_ordered_at timestamptz, p_notes text, p_items jsonb,
  p_customer_name text default 'Walk-in'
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
  update public.orders set ordered_at = coalesce(p_ordered_at, ordered_at), notes = nullif(trim(p_notes), ''),
    customer_name = coalesce(nullif(trim(p_customer_name), ''), 'Walk-in')
  where id = p_order_id;
  select * into existing_order from public.orders where id = p_order_id;
  return existing_order;
end;
$$;

revoke all on function public.create_order_with_items(uuid, timestamptz, text, jsonb) from public, anon, authenticated;
revoke all on function public.update_order_with_items(uuid, timestamptz, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_order_with_items(uuid, timestamptz, text, jsonb, text) to authenticated;
grant execute on function public.update_order_with_items(uuid, timestamptz, text, jsonb, text) to authenticated;
