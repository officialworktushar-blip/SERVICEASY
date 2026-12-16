-- Vendor model: vendors table + helper functions.
-- Depends on: 021_vendor_role_enum.sql (run alone first).

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null,
  owner_name text not null,
  phone text not null,
  email text,
  address text,
  city text,
  gst_no text,
  documents jsonb not null default '{}'::jsonb,
  approval_status public.approval_status not null default 'pending',
  rejection_reason text,
  approved_at timestamptz,
  rejected_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vendors_business_name_length check (char_length(trim(business_name)) between 2 and 160),
  constraint vendors_owner_name_length check (char_length(trim(owner_name)) between 2 and 120),
  constraint vendors_phone_length check (char_length(trim(phone)) between 10 and 20)
);

create index if not exists vendors_profile_idx on public.vendors(profile_id);
create index if not exists vendors_approval_idx on public.vendors(approval_status);
create index if not exists vendors_city_idx on public.vendors(city);
create index if not exists vendors_approved_by_idx on public.vendors(approved_by);

drop trigger if exists set_updated_at on public.vendors;
create trigger set_updated_at before update on public.vendors
  for each row execute function public.set_updated_at();

create or replace function public.is_vendor()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid() and role = 'vendor'
  );
$$;

create or replace function public.current_vendor_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select v.id
  from public.vendors v
  where v.profile_id = auth.uid()
  limit 1;
$$;

revoke all on function public.is_vendor() from public, anon;
grant execute on function public.is_vendor() to authenticated, service_role;

revoke all on function public.current_vendor_id() from public, anon;
grant execute on function public.current_vendor_id() to authenticated, service_role;

alter table public.vendors enable row level security;

drop policy if exists "admins_all_vendors" on public.vendors;
create policy "admins_all_vendors" on public.vendors
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vendor_select_own" on public.vendors;
create policy "vendor_select_own" on public.vendors
  for select to authenticated
  using (profile_id = auth.uid());

-- No vendor INSERT/UPDATE policy on approval columns. Vendors create/update their
-- own record only through server actions using the service-role client after
-- validation. RLS remains the safety net for reads and admin management.

grant select on public.vendors to authenticated;
grant all on public.vendors to service_role;
