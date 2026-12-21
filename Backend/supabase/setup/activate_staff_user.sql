-- Run in Supabase SQL Editor as the project owner after creating/inviting a staff
-- user in Authentication -> Users. Replace the exact email below.
do $$
declare
  target_user_id uuid;
begin
  if not exists (select 1 from public.profiles where role = 'owner' and is_active) then
    raise exception 'An active cafe owner is required to activate staff';
  end if;

  select id into target_user_id
  from auth.users
  where lower(email) = lower('REPLACE_WITH_STAFF_EMAIL');

  if target_user_id is null then
    raise exception 'No Supabase Auth user found for the configured email';
  end if;

  insert into public.profiles(id, email, full_name, role, is_active)
  select id, email, coalesce(raw_user_meta_data ->> 'full_name', ''), 'staff', true
  from auth.users where id = target_user_id
  on conflict (id) do update set role = 'staff', is_active = true, email = excluded.email;
end;
$$;
