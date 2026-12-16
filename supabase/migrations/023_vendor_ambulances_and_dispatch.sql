-- Vendor model: ambulances owned by vendors, per-ambulance live location,
-- vendor-level booking offers, and supporting columns on bookings.
-- Depends on: 022_vendors.sql.

-- Ambulances become vendor-owned fleet units.
alter table public.ambulances
  add column if not exists vendor_id uuid references public.vendors(id) on delete cascade,
  add column if not exists model text,
  add column if not exists year integer,
  add column if not exists equipment text[] not null default '{}'::text[],
  add column if not exists driver_name text,
  add column if not exists driver_phone text,
  add column if not exists driver_profile_id uuid references public.profiles(id) on delete set null,
  add column if not exists documents jsonb not null default '{}'::jsonb,
  add column if not exists verification_status public.approval_status not null default 'pending',
  add column if not exists rejection_reason text,
  add column if not exists availability public.responder_status not null default 'offline',
  add column if not exists created_by uuid,
  add column if not exists rc_number text;

-- One-time backfill for legacy (pre-vendor) ambulances only. vendor_id is null
-- for old rows, so re-running this file never auto-approves new vendor fleet
-- entries that are still pending review.
update public.ambulances
set verification_status = case when is_active then 'approved'::public.approval_status else 'suspended'::public.approval_status end
where verification_status = 'pending'
  and vendor_id is null;

create index if not exists ambulances_vendor_idx on public.ambulances(vendor_id);
create index if not exists ambulances_verification_idx on public.ambulances(verification_status);
create index if not exists ambulances_availability_idx on public.ambulances(availability);
create index if not exists ambulances_driver_profile_idx on public.ambulances(driver_profile_id);
create unique index if not exists ambulances_vehicle_number_key on public.ambulances(vehicle_number);

-- Case-insensitive uniqueness on vehicle numbers. If this fails with a
-- duplicate-key error, clean up duplicate vehicle numbers first, e.g.:
--   select lower(vehicle_number), count(*) from public.ambulances
--   group by 1 having count(*) > 1;
create unique index if not exists ambulances_vehicle_number_lower_key
  on public.ambulances(lower(vehicle_number));

-- Live location is per ambulance (not per responder).
create table if not exists public.ambulance_locations (
  ambulance_id uuid primary key references public.ambulances(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location geography(Point,4326)
    generated always as (
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
    ) stored,
  heading double precision,
  speed double precision,
  accuracy double precision,
  updated_at timestamptz not null default now()
);

create table if not exists public.ambulance_location_history (
  id uuid primary key default gen_random_uuid(),
  ambulance_id uuid not null references public.ambulances(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location geography(Point,4326)
    generated always as (
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
    ) stored,
  heading double precision,
  speed double precision,
  accuracy double precision,
  created_at timestamptz not null default now()
);

create index if not exists ambulance_locations_updated_idx on public.ambulance_locations(updated_at);
create index if not exists ambulance_locations_gist on public.ambulance_locations using gist (location);
create index if not exists ambulance_location_history_ambulance_idx on public.ambulance_location_history(ambulance_id);
create index if not exists ambulance_location_history_created_idx on public.ambulance_location_history(created_at);
create index if not exists ambulance_location_history_gist on public.ambulance_location_history using gist (location);

-- Booking assignment moves to vendor + ambulance. Old columns retained.
alter table public.bookings
  add column if not exists assigned_vendor_id uuid references public.vendors(id) on delete set null,
  add column if not exists assigned_ambulance_id uuid references public.ambulances(id) on delete set null;

create index if not exists bookings_assigned_vendor_idx on public.bookings(assigned_vendor_id);
create index if not exists bookings_assigned_ambulance_idx on public.bookings(assigned_ambulance_id);

-- Vendor-level offers. A booking can be offered to many vendors; each vendor
-- sees one suggested ambulance and may accept with a chosen ambulance.
alter table public.booking_requests
  add column if not exists vendor_id uuid references public.vendors(id) on delete cascade,
  add column if not exists suggested_ambulance_id uuid references public.ambulances(id) on delete set null,
  add column if not exists ambulance_id uuid references public.ambulances(id) on delete set null;

alter table public.booking_requests
  alter column responder_id drop not null;

create index if not exists booking_requests_vendor_idx on public.booking_requests(vendor_id);
create index if not exists booking_requests_ambulance_idx on public.booking_requests(ambulance_id);
create unique index if not exists booking_requests_booking_vendor_key
  on public.booking_requests(booking_id, vendor_id)
  where vendor_id is not null;

-- Realtime: add new tables safely.
do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'vendors',
    'ambulances',
    'ambulance_locations',
    'ambulance_location_history',
    'booking_requests',
    'bookings'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = target_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', target_table);
    end if;

    execute format('alter table public.%I replica identity full', target_table);
  end loop;
end $$;
