create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ambulance_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  icon text not null default 'ambulance',
  base_price numeric(10,2) not null default 0,
  per_km_price numeric(10,2) not null default 0,
  is_active boolean not null default true,
  is_enquiry_only boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.responders (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  approval_status public.approval_status not null default 'pending',
  status public.responder_status not null default 'offline',
  vehicle_number text not null,
  category_id uuid references public.ambulance_categories(id) on delete set null,
  license_no text,
  documents jsonb not null default '{}'::jsonb,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ambulances (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.ambulance_categories(id) on delete restrict,
  vehicle_number text not null unique,
  responder_id uuid references public.responders(id) on delete set null,
  station_address text,
  station_lat double precision not null check (station_lat between -90 and 90),
  station_lng double precision not null check (station_lng between -180 and 180),
  station_location geography(Point,4326)
    generated always as (
      ST_SetSRID(ST_MakePoint(station_lng, station_lat), 4326)::geography
    ) stored,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.responder_locations (
  responder_id uuid primary key references public.responders(id) on delete cascade,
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

create table if not exists public.responder_location_history (
  id uuid primary key default gen_random_uuid(),
  responder_id uuid not null references public.responders(id) on delete cascade,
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

create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  phone text,
  type text not null default 'hospital',
  emergency_available boolean not null default false,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location geography(Point,4326)
    generated always as (
      ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
    ) stored,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  tracking_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  category_id uuid not null references public.ambulance_categories(id) on delete restrict,
  pickup_lat double precision not null check (pickup_lat between -90 and 90),
  pickup_lng double precision not null check (pickup_lng between -180 and 180),
  pickup_address text not null,
  pickup_location geography(Point,4326)
    generated always as (
      ST_SetSRID(ST_MakePoint(pickup_lng, pickup_lat), 4326)::geography
    ) stored,
  hospital_id uuid references public.hospitals(id) on delete set null,
  destination_text text,
  destination_lat double precision check (destination_lat between -90 and 90),
  destination_lng double precision check (destination_lng between -180 and 180),
  destination_location geography(Point,4326)
    generated always as (
      case
        when destination_lat is null or destination_lng is null then null
        else ST_SetSRID(ST_MakePoint(destination_lng, destination_lat), 4326)::geography
      end
    ) stored,
  distance_km numeric(10,2) not null default 0,
  estimated_fare numeric(10,2) not null default 0,
  booking_fee numeric(10,2) not null default 0,
  status public.booking_status not null default 'pending_payment',
  assigned_responder_id uuid references public.responders(id) on delete set null,
  search_radius_km numeric(6,2) not null default 5,
  search_started_at timestamptz,
  accepted_at timestamptz,
  on_the_way_at timestamptz,
  arrived_at timestamptz,
  picked_up_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  refund_flagged boolean not null default false,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  responder_id uuid not null references public.responders(id) on delete cascade,
  status public.request_status not null default 'sent',
  distance_km numeric(10,2) not null default 0,
  sent_at timestamptz not null default now(),
  expires_at timestamptz,
  responded_at timestamptz,
  unique (booking_id, responder_id)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  amount numeric(10,2) not null,
  currency text not null default 'INR',
  status public.payment_status not null default 'created',
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  booking_id uuid not null references public.bookings(id) on delete restrict,
  amount numeric(10,2) not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  razorpay_refund_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0,
  window_start timestamptz not null default now()
);

create index if not exists ambulances_category_idx on public.ambulances(category_id);
create index if not exists ambulances_responder_idx on public.ambulances(responder_id);
create index if not exists ambulances_active_idx on public.ambulances(is_active);
create index if not exists ambulances_station_gist on public.ambulances using gist (station_location);

create index if not exists responders_profile_idx on public.responders(profile_id);
create index if not exists responders_category_idx on public.responders(category_id);
create index if not exists responders_status_idx on public.responders(status);
create index if not exists responders_approval_idx on public.responders(approval_status);

create index if not exists responder_locations_updated_idx on public.responder_locations(updated_at);
create index if not exists responder_locations_gist on public.responder_locations using gist (location);
create index if not exists responder_location_history_responder_idx on public.responder_location_history(responder_id);
create index if not exists responder_location_history_created_idx on public.responder_location_history(created_at);
create index if not exists responder_location_history_gist on public.responder_location_history using gist (location);

create index if not exists hospitals_active_idx on public.hospitals(is_active);
create index if not exists hospitals_emergency_idx on public.hospitals(emergency_available);
create index if not exists hospitals_gist on public.hospitals using gist (location);

create index if not exists bookings_customer_idx on public.bookings(customer_id);
create index if not exists bookings_category_idx on public.bookings(category_id);
create index if not exists bookings_hospital_idx on public.bookings(hospital_id);
create index if not exists bookings_assigned_responder_idx on public.bookings(assigned_responder_id);
create index if not exists bookings_status_idx on public.bookings(status);
create index if not exists bookings_created_idx on public.bookings(created_at);
create index if not exists bookings_pickup_gist on public.bookings using gist (pickup_location);
create index if not exists bookings_destination_gist on public.bookings using gist (destination_location) where destination_location is not null;

create index if not exists booking_requests_booking_idx on public.booking_requests(booking_id);
create index if not exists booking_requests_responder_idx on public.booking_requests(responder_id);
create index if not exists booking_requests_status_idx on public.booking_requests(status);

create index if not exists payments_booking_idx on public.payments(booking_id);
create index if not exists payments_status_idx on public.payments(status);
create index if not exists refunds_payment_idx on public.refunds(payment_id);
create index if not exists refunds_booking_idx on public.refunds(booking_id);
create index if not exists audit_logs_admin_idx on public.audit_logs(admin_id);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at);
