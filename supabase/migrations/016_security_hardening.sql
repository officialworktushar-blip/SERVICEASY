begin;

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_session_role text := session_user;
begin
  if v_jwt_role = 'service_role'
     or v_session_role in ('service_role', 'postgres', 'supabase_auth_admin') then
    return new;
  end if;

  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only administrators can change profile roles';
  end if;

  return new;
end;
$$;

create or replace function public.guard_responder_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_session_role text := session_user;
begin
  if v_jwt_role = 'service_role'
     or v_session_role in ('service_role', 'postgres', 'supabase_auth_admin') then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  if new.approval_status is distinct from old.approval_status then
    raise exception 'Only administrators can change responder approval status';
  end if;

  if new.category_id is distinct from old.category_id
     or new.vehicle_number is distinct from old.vehicle_number
     or new.license_no is distinct from old.license_no then
    raise exception 'Only administrators can change responder category or vehicle details';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_profile_role() from public, anon, authenticated;
revoke all on function public.guard_responder_approval() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.broadcast_booking_location() from public, anon, authenticated;
revoke all on function public.broadcast_booking_status() from public, anon, authenticated;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

revoke all on function public.is_responder() from public, anon;

drop policy if exists "admins_all_audit_logs" on public.audit_logs;
create policy "admins_read_audit_logs" on public.audit_logs
  for select to authenticated
  using (public.is_admin());
revoke insert, update, delete on public.audit_logs from anon, authenticated;

drop policy if exists "admins_all_rate_limits" on public.rate_limits;
create policy "admins_read_rate_limits" on public.rate_limits
  for select to authenticated
  using (public.is_admin());
revoke insert, update, delete on public.rate_limits from anon, authenticated;

revoke insert, update, delete on public.refunds from anon, authenticated;
revoke insert, update, delete on public.payments from anon, authenticated;
revoke update, delete on public.enquiries from anon, authenticated;
revoke insert, update, delete on public.ambulance_categories from anon;
revoke insert, update, delete on public.hospitals from anon;
revoke insert, update, delete on public.settings from anon;

drop policy if exists "responder_manage_own_location" on public.responder_locations;
create policy "responder_select_own_location" on public.responder_locations
  for select to authenticated
  using (responder_id in (select id from public.responders where profile_id = auth.uid()));
revoke insert, update, delete on public.responder_locations from anon, authenticated;

drop policy if exists "booking_token_broadcasts" on realtime.messages;
create policy "booking_token_broadcasts" on realtime.messages
  for select to anon, authenticated
  using (topic ~ '^booking:[a-f0-9]{16,64}$');

commit;
