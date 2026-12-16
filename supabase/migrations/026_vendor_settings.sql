-- Vendor-model dispatch settings + small spec-alignment fixes.
-- Depends on: 025_vendor_rls.sql (and everything before it).

-- Vendor offer / ambulance location tuning. Shape matches public.settings
-- (key text pk, value jsonb, description text).
insert into public.settings (key, value, description)
values
  ('vendor_offer_count', '{"count": 5}'::jsonb, 'Number of nearest eligible vendors offered a paid booking at once.'),
  ('vendor_offer_timeout_seconds', '{"seconds": 60}'::jsonb, 'Time a vendor has to accept a booking offer before it expires.'),
  ('ambulance_location_fresh_seconds', '{"seconds": 120}'::jsonb, 'Maximum age of ambulance live location before dispatch falls back to the station location.'),
  ('ambulance_stale_minutes', '{"minutes": 10}'::jsonb, 'Minutes without an ambulance location update before a live-tracked ambulance is marked offline.')
on conflict (key) do nothing;

-- Let anon/authenticated read the new dispatch settings. Same safe-key list
-- style as 008_settings.sql, extended with the vendor keys.
drop policy if exists "public_read_safe_settings" on public.settings;
create policy "public_read_safe_settings" on public.settings
  for select to anon, authenticated
  using (
    key in (
      'booking_fee',
      'radii',
      'notify_count',
      'accept_timeout_seconds',
      'responder_stale_timeout',
      'support_phone',
      'vendor_offer_count',
      'vendor_offer_timeout_seconds',
      'ambulance_location_fresh_seconds',
      'ambulance_stale_minutes'
    )
  );

-- vendors.approved_by should reference profiles(id) (same id space as
-- auth.users). Recreates the FK idempotently.
alter table public.vendors drop constraint if exists vendors_approved_by_fkey;
alter table public.vendors
  add constraint vendors_approved_by_fkey
  foreign key (approved_by) references public.profiles(id) on delete set null;

-- ambulance_locations.location is generated from non-null lat/lng columns;
-- enforce NOT NULL to match the spec.
alter table public.ambulance_locations alter column location set not null;
