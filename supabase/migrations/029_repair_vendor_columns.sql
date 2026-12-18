-- Repair migration: re-apply the vendor/dispatch column adds for databases
-- where 022_vendors.sql / 023_vendor_ambulances_and_dispatch.sql were never
-- run (or only partially applied). Every statement is idempotent
-- (add column if not exists / drop not null), so it is safe to run again on
-- databases that already have the columns.
--
-- bookings.accepted_at has existed since 003_tables.sql; it is re-asserted
-- here only for completeness and is a no-op where present.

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
  add column if not exists created_by uuid;

alter table public.bookings
  add column if not exists assigned_vendor_id uuid references public.vendors(id) on delete set null,
  add column if not exists assigned_ambulance_id uuid references public.ambulances(id) on delete set null,
  add column if not exists accepted_at timestamptz;

alter table public.booking_requests
  add column if not exists vendor_id uuid references public.vendors(id) on delete cascade,
  add column if not exists suggested_ambulance_id uuid references public.ambulances(id) on delete set null,
  add column if not exists ambulance_id uuid references public.ambulances(id) on delete set null;

-- Vendor-level booking offers carry responder_id = null; 003_tables.sql
-- created the column NOT NULL and 023_vendor_ambulances_and_dispatch.sql
-- relaxed it. Re-assert the relaxation so vendor dispatch inserts succeed.
alter table public.booking_requests
  alter column responder_id drop not null;
