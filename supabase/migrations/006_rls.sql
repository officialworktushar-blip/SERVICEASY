alter table public.profiles enable row level security;
alter table public.ambulance_categories enable row level security;
alter table public.responders enable row level security;
alter table public.ambulances enable row level security;
alter table public.responder_locations enable row level security;
alter table public.responder_location_history enable row level security;
alter table public.hospitals enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_requests enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.settings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;

drop policy if exists "admins_all_profiles" on public.profiles;
create policy "admins_all_profiles" on public.profiles
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "users_select_own_profile" on public.profiles;
create policy "users_select_own_profile" on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists "users_update_own_profile" on public.profiles;
create policy "users_update_own_profile" on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "admins_all_categories" on public.ambulance_categories;
create policy "admins_all_categories" on public.ambulance_categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public_active_categories" on public.ambulance_categories;
create policy "public_active_categories" on public.ambulance_categories
  for select to anon, authenticated
  using (is_active);

drop policy if exists "admins_all_responders" on public.responders;
create policy "admins_all_responders" on public.responders
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "responder_select_own" on public.responders;
create policy "responder_select_own" on public.responders
  for select to authenticated
  using (profile_id = auth.uid());

drop policy if exists "responder_update_own" on public.responders;
create policy "responder_update_own" on public.responders
  for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

drop policy if exists "admins_all_ambulances" on public.ambulances;
create policy "admins_all_ambulances" on public.ambulances
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "responder_select_own_ambulance" on public.ambulances;
create policy "responder_select_own_ambulance" on public.ambulances
  for select to authenticated
  using (responder_id in (select id from public.responders where profile_id = auth.uid()));

drop policy if exists "admins_all_locations" on public.responder_locations;
create policy "admins_all_locations" on public.responder_locations
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "responder_manage_own_location" on public.responder_locations;
create policy "responder_manage_own_location" on public.responder_locations
  for all to authenticated
  using (responder_id in (select id from public.responders where profile_id = auth.uid()))
  with check (responder_id in (select id from public.responders where profile_id = auth.uid()));

drop policy if exists "admins_all_location_history" on public.responder_location_history;
create policy "admins_all_location_history" on public.responder_location_history
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "responder_select_own_history" on public.responder_location_history;
create policy "responder_select_own_history" on public.responder_location_history
  for select to authenticated
  using (responder_id in (select id from public.responders where profile_id = auth.uid()));

drop policy if exists "admins_all_hospitals" on public.hospitals;
create policy "admins_all_hospitals" on public.hospitals
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public_active_hospitals" on public.hospitals;
create policy "public_active_hospitals" on public.hospitals
  for select to anon, authenticated
  using (is_active);

drop policy if exists "admins_all_bookings" on public.bookings;
create policy "admins_all_bookings" on public.bookings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "responder_select_assigned_bookings" on public.bookings;
create policy "responder_select_assigned_bookings" on public.bookings
  for select to authenticated
  using (
    assigned_responder_id in (select id from public.responders where profile_id = auth.uid())
    or exists (
      select 1
      from public.booking_requests br
      where br.booking_id = bookings.id
        and br.responder_id in (select id from public.responders where profile_id = auth.uid())
    )
  );

drop policy if exists "admins_all_booking_requests" on public.booking_requests;
create policy "admins_all_booking_requests" on public.booking_requests
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "responder_select_own_requests" on public.booking_requests;
create policy "responder_select_own_requests" on public.booking_requests
  for select to authenticated
  using (responder_id in (select id from public.responders where profile_id = auth.uid()));

drop policy if exists "admins_all_payments" on public.payments;
create policy "admins_all_payments" on public.payments
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins_all_refunds" on public.refunds;
create policy "admins_all_refunds" on public.refunds
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins_all_settings" on public.settings;
create policy "admins_all_settings" on public.settings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public_read_safe_settings" on public.settings;
create policy "public_read_safe_settings" on public.settings
  for select to anon, authenticated
  using (key in ('booking_fee', 'radii', 'notify_count', 'accept_timeout_seconds', 'support_phone'));

drop policy if exists "admins_all_audit_logs" on public.audit_logs;
create policy "admins_all_audit_logs" on public.audit_logs
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins_all_rate_limits" on public.rate_limits;
create policy "admins_all_rate_limits" on public.rate_limits
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant usage on schema public to anon, authenticated, service_role;
grant select on public.ambulance_categories to anon, authenticated, service_role;
grant select on public.hospitals to anon, authenticated, service_role;
grant select on public.settings to anon, authenticated, service_role;

grant all on public.profiles, public.ambulance_categories, public.responders, public.ambulances,
  public.responder_locations, public.responder_location_history, public.hospitals, public.bookings,
  public.booking_requests, public.payments, public.refunds, public.settings, public.audit_logs,
  public.rate_limits to service_role;
