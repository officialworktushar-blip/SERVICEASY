create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  requested_role text := coalesce(new.raw_user_meta_data ->> 'role', 'customer');
  resolved_role public.user_role := 'customer';
begin
  if requested_role = 'responder' then
    resolved_role := 'responder';
  end if;

  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    resolved_role,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(coalesce(new.phone, new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do update
  set
    full_name = coalesce(public.profiles.full_name, excluded.full_name),
    phone = coalesce(public.profiles.phone, excluded.phone),
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role is distinct from old.role then
    if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
       or current_user in ('service_role', 'postgres', 'supabase_auth_admin') then
      return new;
    end if;

    if not public.is_admin() then
      raise exception 'Only administrators can change profile roles';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

create or replace function public.guard_responder_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.approval_status is distinct from old.approval_status then
    if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
       or current_user in ('service_role', 'postgres', 'supabase_auth_admin') then
      return new;
    end if;

    if not public.is_admin() then
      raise exception 'Only administrators can change responder approval status';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_responder_approval on public.responders;
create trigger guard_responder_approval
  before update on public.responders
  for each row execute function public.guard_responder_approval();

drop policy if exists "responder_insert_own_pending" on public.responders;
create policy "responder_insert_own_pending" on public.responders
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and approval_status = 'pending'
    and status = 'offline'
  );

grant insert on public.responders to authenticated;
