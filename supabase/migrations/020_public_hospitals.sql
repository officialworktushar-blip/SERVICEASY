-- Public hospital directory feed.
-- Returns numeric lat/lng for every active hospital. Coordinates are derived
-- from the PostGIS location column with ST_Y/ST_X (location stores points as
-- (lng, lat); the client converts back to Leaflet's [lat, lng] order).
-- lat/lng fall back to the plain columns when location is unavailable.

create or replace function public.get_public_hospitals()
returns table (
  id uuid,
  name text,
  address text,
  phone text,
  type text,
  emergency_available boolean,
  lat double precision,
  lng double precision
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    h.id,
    h.name,
    h.address,
    h.phone,
    h.type,
    h.emergency_available,
    coalesce(ST_Y(h.location::geometry), h.lat) as lat,
    coalesce(ST_X(h.location::geometry), h.lng) as lng
  from public.hospitals h
  where h.is_active = true
  order by h.name asc;
$$;

revoke all on function public.get_public_hospitals() from public;
grant execute on function public.get_public_hospitals() to anon, authenticated, service_role;

-- Keep direct table reads of active hospitals public (idempotent).
drop policy if exists "public_active_hospitals" on public.hospitals;
create policy "public_active_hospitals" on public.hospitals
  for select to anon, authenticated
  using (is_active = true);

grant select on public.hospitals to anon, authenticated, service_role;
