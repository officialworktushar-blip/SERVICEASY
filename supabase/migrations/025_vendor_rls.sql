-- RLS for vendor model tables and vendor/driver access to bookings.
-- Depends on: 024_vendor_dispatch_functions.sql.

alter table public.ambulance_locations enable row level security;
alter table public.ambulance_location_history enable row level security;

-- Vendors: already enabled in 022.

-- Ambulances: admins already have ALL (006). Add vendor/driver read access.
drop policy if exists "vendor_select_own_ambulances" on public.ambulances;
create policy "vendor_select_own_ambulances" on public.ambulances
  for select to authenticated
  using (
    vendor_id in (select id from public.vendors where profile_id = auth.uid())
  );

drop policy if exists "driver_select_assigned_ambulance" on public.ambulances;
create policy "driver_select_assigned_ambulance" on public.ambulances
  for select to authenticated
  using (driver_profile_id = auth.uid());

-- No authenticated insert/update/delete policies for vendors/drivers on ambulances.
-- Fleet mutations go through server actions using service-role client after validation.

-- Ambulance locations
drop policy if exists "admins_all_ambulance_locations" on public.ambulance_locations;
create policy "admins_all_ambulance_locations" on public.ambulance_locations
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vendor_select_own_ambulance_locations" on public.ambulance_locations;
create policy "vendor_select_own_ambulance_locations" on public.ambulance_locations
  for select to authenticated
  using (
    ambulance_id in (
      select a.id from public.ambulances a
      join public.vendors v on v.id = a.vendor_id
      where v.profile_id = auth.uid()
    )
  );

drop policy if exists "driver_select_own_ambulance_location" on public.ambulance_locations;
create policy "driver_select_own_ambulance_location" on public.ambulance_locations
  for select to authenticated
  using (
    ambulance_id in (
      select id from public.ambulances where driver_profile_id = auth.uid()
    )
  );

-- Location writes happen via security-definer RPC (upsert_ambulance_location).
revoke insert, update, delete on public.ambulance_locations from anon, authenticated;

-- Ambulance location history
drop policy if exists "admins_all_ambulance_location_history" on public.ambulance_location_history;
create policy "admins_all_ambulance_location_history" on public.ambulance_location_history
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vendor_select_own_ambulance_location_history" on public.ambulance_location_history;
create policy "vendor_select_own_ambulance_location_history" on public.ambulance_location_history
  for select to authenticated
  using (
    ambulance_id in (
      select a.id from public.ambulances a
      join public.vendors v on v.id = a.vendor_id
      where v.profile_id = auth.uid()
    )
  );

drop policy if exists "driver_select_own_ambulance_location_history" on public.ambulance_location_history;
create policy "driver_select_own_ambulance_location_history" on public.ambulance_location_history
  for select to authenticated
  using (
    ambulance_id in (
      select id from public.ambulances where driver_profile_id = auth.uid()
    )
  );

revoke insert, update, delete on public.ambulance_location_history from anon, authenticated;

-- Bookings: vendors see bookings assigned to them; drivers see bookings assigned to their ambulance.
drop policy if exists "vendor_select_assigned_bookings" on public.bookings;
create policy "vendor_select_assigned_bookings" on public.bookings
  for select to authenticated
  using (
    assigned_vendor_id in (select id from public.vendors where profile_id = auth.uid())
    or exists (
      select 1
      from public.booking_requests br
      join public.vendors v on v.id = br.vendor_id
      where br.booking_id = bookings.id
        and v.profile_id = auth.uid()
    )
  );

drop policy if exists "driver_select_assigned_bookings" on public.bookings;
create policy "driver_select_assigned_bookings" on public.bookings
  for select to authenticated
  using (
    assigned_ambulance_id in (
      select id from public.ambulances where driver_profile_id = auth.uid()
    )
  );

-- Booking requests: vendors see their own offers.
drop policy if exists "vendor_select_own_booking_requests" on public.booking_requests;
create policy "vendor_select_own_booking_requests" on public.booking_requests
  for select to authenticated
  using (
    vendor_id in (select id from public.vendors where profile_id = auth.uid())
  );

-- Storage: ensure owner/admin policies exist for responder-documents bucket.
-- (009 already created them; keep idempotent.)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'responder-documents',
  'responder-documents',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "responder_documents_owner_all" on storage.objects;
create policy "responder_documents_owner_all" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'responder-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'responder-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "responder_documents_admin_all" on storage.objects;
create policy "responder_documents_admin_all" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'responder-documents'
    and public.is_admin()
  )
  with check (
    bucket_id = 'responder-documents'
    and public.is_admin()
  );

-- Grants (RLS still applies). vendors table was granted in 022.
grant select on public.ambulance_locations to authenticated;
grant select on public.ambulance_location_history to authenticated;
grant select on public.vendors to authenticated;
grant select, insert, update, delete on public.ambulances to authenticated;
grant select, insert, update, delete on public.bookings to authenticated;
grant select, insert, update, delete on public.booking_requests to authenticated;

grant all on public.vendors, public.ambulance_locations, public.ambulance_location_history to service_role;

-- Ambulances: vendors may manage their own fleet rows directly from the
-- client, but they can never approve themselves.
--
-- INSERT is forced to verification_status = 'pending' by the WITH CHECK.
-- UPDATE/DELETE are limited to rows the caller's vendor owns. Approval columns
-- (verification_status, rejection_reason) are additionally protected by
-- column-level privileges below: authenticated roles cannot UPDATE those
-- columns at all, so approval changes only happen through service-role server
-- actions after requireAdmin(). RLS remains the row-level safety net.
drop policy if exists "vendor_insert_own_ambulances" on public.ambulances;
create policy "vendor_insert_own_ambulances" on public.ambulances
  for insert to authenticated
  with check (
    vendor_id = public.current_vendor_id()
    and verification_status = 'pending'
  );

drop policy if exists "vendor_update_own_ambulances" on public.ambulances;
create policy "vendor_update_own_ambulances" on public.ambulances
  for update to authenticated
  using (vendor_id = public.current_vendor_id())
  with check (vendor_id = public.current_vendor_id());

drop policy if exists "vendor_delete_own_ambulances" on public.ambulances;
create policy "vendor_delete_own_ambulances" on public.ambulances
  for delete to authenticated
  using (vendor_id = public.current_vendor_id());

-- Replace the table-level UPDATE grant with column-level grants that exclude
-- verification_status and rejection_reason (and the immutable/system columns).
-- service_role keeps ALL, so admin approval flows are unaffected.
revoke update on public.ambulances from authenticated;
grant update (
  category_id,
  vehicle_number,
  responder_id,
  station_address,
  station_lat,
  station_lng,
  is_active,
  vendor_id,
  model,
  year,
  equipment,
  driver_name,
  driver_phone,
  driver_profile_id,
  documents,
  availability,
  rc_number,
  created_by
) on public.ambulances to authenticated;
