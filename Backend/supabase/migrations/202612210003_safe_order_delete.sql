-- Add an explicit safe delete workflow for unpaid orders.
-- Paid orders and orders referenced by financial corrections remain protected.
create or replace function public.delete_unpaid_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target_order public.orders;
begin
  if not private.is_active_cafe_user() then raise exception 'Active cafe profile required'; end if;
  select * into target_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order does not exist'; end if;
  perform private.require_open_business_day(target_order.business_day_id);
  if exists (select 1 from public.payments where order_id = p_order_id) then
    raise exception 'Orders with payments cannot be deleted; use an authorized adjustment instead';
  end if;
  if exists (select 1 from public.financial_adjustments where order_id = p_order_id) then
    raise exception 'Orders referenced by financial adjustments cannot be deleted';
  end if;

  -- Delete child rows while the parent order still exists: the item guard trigger
  -- verifies the open business day using its parent order.
  delete from public.order_items where order_id = p_order_id;
  delete from public.orders where id = p_order_id;
end;
$$;

revoke all on function public.delete_unpaid_order(uuid) from public, anon;
grant execute on function public.delete_unpaid_order(uuid) to authenticated;
revoke delete on public.orders from authenticated;
