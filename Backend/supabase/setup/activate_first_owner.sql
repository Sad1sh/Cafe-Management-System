-- Run once in Supabase SQL Editor after creating the first cafe Auth user.
-- Replace the email below with that exact account email. This only succeeds while
-- no active owner exists. Keep public sign-up disabled in Supabase Auth.
do $$
declare
  target_user_id uuid;
begin
  if exists (select 1 from public.profiles where role = 'owner' and is_active) then
    raise exception 'An active owner already exists; refusing first-owner bootstrap';
  end if;

  select id into target_user_id
  from auth.users
  where lower(email) = lower('REPLACE_WITH_OWNER_EMAIL');

  if target_user_id is null then
    raise exception 'No Supabase Auth user found for the configured email';
  end if;

  insert into public.profiles(id, email, full_name, role, is_active)
  select id, email, coalesce(raw_user_meta_data ->> 'full_name', ''), 'owner', true
  from auth.users where id = target_user_id
  on conflict (id) do update set role = 'owner', is_active = true, email = excluded.email;
end;
$$;
