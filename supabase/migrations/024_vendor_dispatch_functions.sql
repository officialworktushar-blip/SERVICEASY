-- Vendor-model dispatch and live-location functions.
-- Depends on: 023_vendor_ambulances_and_dispatch.sql.
--
-- Several functions changed signature/return type versus the first vendor
-- draft, so the old versions are dropped explicitly before recreating them.

drop function if exists public.find_nearby_vendor_ambulances(uuid, numeric, integer);
drop function if exists public.find_nearby_vendor_ambulances(uuid, double precision, integer);
drop function if exists public.update_trip_status_vendor(uuid, text, uuid);
drop function if exists public.update_trip_status_vendor(uuid, public.booking_status, uuid);
drop function if exists public.upsert_ambulance_location(uuid, double precision, double precision, double precision, double precision, double precision);

create or replace function public.find_nearby_vendor_ambulances(
  p_booking_id uuid,
  p_radius_km double precision,
  p_limit integer default 5
)
returns table (
  vendor_id uuid,
  ambulance_id uuid,
  distance_km double precision
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_fresh_seconds integer := 120;
begin
  select coalesce(
    nullif(value ->> 'seconds', '')::integer,
    nullif(value ->> 'ambulance_location_fresh_seconds', '')::integer,
    120
  )
  into v_fresh_seconds
  from public.settings
  where key = 'ambulance_location_fresh_seconds';

  v_fresh_seconds := greatest(1, coalesce(v_fresh_seconds, 120));

  return query
  with candidates as (
    select
      v.id as vendor_id,
      a.id as ambulance_id,
      ST_Distance(loc.geo, b.pickup_location) / 1000.0 as distance_km,
      row_number() over (
        partition by v.id
        order by ST_Distance(loc.geo, b.pickup_location), a.created_at
      ) as vendor_rank
    from public.bookings b
    join public.vendors v
      on v.approval_status = 'approved'
    join public.ambulances a
      on a.vendor_id = v.id
     and a.category_id = b.category_id
     and a.is_active = true
     and a.verification_status = 'approved'
     and a.availability = 'available'
    left join public.ambulance_locations al
      on al.ambulance_id = a.id
    cross join lateral (
      select case
        when al.updated_at >= now() - make_interval(secs => v_fresh_seconds) then al.location
        else a.station_location
      end as geo
    ) loc
    where b.id = p_booking_id
      and b.status = 'searching'
      and ST_DWithin(loc.geo, b.pickup_location, p_radius_km * 1000.0)
      and not exists (
        select 1
        from public.booking_requests br
        where br.booking_id = p_booking_id
          and br.vendor_id = v.id
      )
  )
  select c.vendor_id, c.ambulance_id, c.distance_km
  from candidates c
  where c.vendor_rank = 1
  order by c.distance_km
  limit greatest(1, least(p_limit, 30));
end;
$$;

create or replace function public.accept_booking_by_vendor(
  p_booking_id uuid,
  p_ambulance_id uuid,
  p_vendor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_ambulance public.ambulances%rowtype;
  v_vendor public.vendors%rowtype;
  v_vendor_id uuid;
  v_is_service_role boolean;
  v_accepted_id uuid;
begin
  v_is_service_role := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    or coalesce(auth.role(), '') = 'service_role';

  -- An explicit p_vendor_id is only honoured for service-role callers
  -- (server actions). Authenticated vendors always resolve to their own row.
  v_vendor_id := case
    when p_vendor_id is not null and v_is_service_role then p_vendor_id
    else public.current_vendor_id()
  end;

  if v_vendor_id is null then
    return jsonb_build_object('ok', false, 'reason', 'vendor_not_found');
  end if;

  select * into v_vendor
  from public.vendors
  where id = v_vendor_id;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'vendor_not_found');
  end if;

  if v_vendor.approval_status <> 'approved' then
    return jsonb_build_object('ok', false, 'reason', 'vendor_not_approved');
  end if;

  select * into v_ambulance
  from public.ambulances
  where id = p_ambulance_id;

  if not found or v_ambulance.vendor_id is distinct from v_vendor_id then
    return jsonb_build_object('ok', false, 'reason', 'not_your_ambulance');
  end if;

  if not (v_ambulance.is_active and v_ambulance.verification_status = 'approved' and v_ambulance.availability = 'available') then
    return jsonb_build_object('ok', false, 'reason', 'ambulance_unavailable');
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'booking_not_found');
  end if;

  if v_ambulance.category_id is distinct from v_booking.category_id then
    return jsonb_build_object('ok', false, 'reason', 'category_mismatch');
  end if;

  -- Atomic first-vendor-wins: only one caller can flip a searching booking.
  update public.bookings
  set
    status = 'accepted',
    assigned_vendor_id = v_vendor_id,
    assigned_ambulance_id = p_ambulance_id,
    accepted_at = now(),
    updated_at = now()
  where id = p_booking_id
    and status = 'searching'
    and assigned_vendor_id is null
  returning id into v_accepted_id;

  if v_accepted_id is null then
    return jsonb_build_object('ok', false, 'reason', 'already_taken');
  end if;

  -- Mark this vendor's offer accepted with the chosen ambulance.
  update public.booking_requests
  set status = 'accepted', ambulance_id = p_ambulance_id, responded_at = now()
  where booking_id = p_booking_id
    and vendor_id = v_vendor_id
    and status = 'sent';

  -- Cancel every remaining open offer for this booking.
  update public.booking_requests
  set status = 'cancelled', responded_at = now()
  where booking_id = p_booking_id
    and status = 'sent';

  update public.ambulances
  set availability = 'busy', updated_at = now()
  where id = p_ambulance_id;

  return jsonb_build_object(
    'ok', true,
    'vendor_id', v_vendor_id,
    'ambulance_id', p_ambulance_id
  );
end;
$$;

create or replace function public.update_trip_status_vendor(
  p_booking_id uuid,
  p_new_status public.booking_status,
  p_actor_profile_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_ambulance public.ambulances%rowtype;
  v_vendor public.vendors%rowtype;
  v_actor uuid;
  v_is_service_role boolean;
  v_is_admin_actor boolean;
  v_allowed boolean := false;
begin
  v_actor := coalesce(p_actor_profile_id, auth.uid());
  v_is_service_role := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    or coalesce(auth.role(), '') = 'service_role';

  if v_actor is null and not v_is_service_role then
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_booking.assigned_vendor_id is null or v_booking.assigned_ambulance_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_assigned');
  end if;

  select * into v_vendor
  from public.vendors
  where id = v_booking.assigned_vendor_id;

  select * into v_ambulance
  from public.ambulances
  where id = v_booking.assigned_ambulance_id;

  v_is_admin_actor := v_actor is not null and exists (
    select 1
    from public.profiles
    where id = v_actor and role = 'admin'
  );

  if not coalesce(
    v_is_service_role
    or (v_actor is not null and v_actor = v_vendor.profile_id)
    or (v_actor is not null and v_actor = v_ambulance.driver_profile_id)
    or v_is_admin_actor,
    false
  ) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  v_allowed := case
    when v_booking.status = 'accepted' and p_new_status = 'on_the_way' then true
    when v_booking.status = 'on_the_way' and p_new_status = 'arrived' then true
    when v_booking.status = 'arrived' and p_new_status = 'picked_up' then true
    when v_booking.status = 'picked_up' and p_new_status = 'completed' then true
    when v_booking.status in ('accepted', 'on_the_way', 'arrived') and p_new_status = 'cancelled' then true
    else false
  end;

  if not v_allowed then
    return jsonb_build_object('ok', false, 'reason', 'invalid_transition');
  end if;

  update public.bookings
  set
    status = p_new_status,
    on_the_way_at = case when p_new_status = 'on_the_way' then now() else on_the_way_at end,
    arrived_at = case when p_new_status = 'arrived' then now() else arrived_at end,
    picked_up_at = case when p_new_status = 'picked_up' then now() else picked_up_at end,
    completed_at = case when p_new_status = 'completed' then now() else completed_at end,
    cancelled_at = case when p_new_status = 'cancelled' then now() else cancelled_at end,
    updated_at = now()
  where id = p_booking_id;

  if p_new_status in ('completed', 'cancelled') then
    update public.ambulances
    set availability = 'available', updated_at = now()
    where id = v_booking.assigned_ambulance_id
      and availability = 'busy';
  end if;

  return jsonb_build_object('ok', true, 'status', p_new_status::text);
end;
$$;

create or replace function public.upsert_ambulance_location(
  p_ambulance_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_heading double precision default null,
  p_speed double precision default null,
  p_accuracy double precision default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ambulance public.ambulances%rowtype;
  v_vendor_profile_id uuid;
  v_last_history timestamptz;
  v_is_service_role boolean;
begin
  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lng < -180 or p_lng > 180 then
    raise exception 'invalid_coordinates';
  end if;

  select * into v_ambulance
  from public.ambulances
  where id = p_ambulance_id;

  if not found then
    raise exception 'ambulance_not_found';
  end if;

  select profile_id into v_vendor_profile_id
  from public.vendors
  where id = v_ambulance.vendor_id;

  v_is_service_role := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    or coalesce(auth.role(), '') = 'service_role';

  if not coalesce(
    v_is_service_role
    or (auth.uid() is not null and v_vendor_profile_id = auth.uid())
    or (auth.uid() is not null and v_ambulance.driver_profile_id = auth.uid()),
    false
  ) then
    raise exception 'forbidden';
  end if;

  insert into public.ambulance_locations as loc (
    ambulance_id, lat, lng, heading, speed, accuracy, updated_at
  )
  values (
    p_ambulance_id, p_lat, p_lng, p_heading, p_speed, p_accuracy, now()
  )
  on conflict (ambulance_id) do update
  set
    lat = excluded.lat,
    lng = excluded.lng,
    heading = excluded.heading,
    speed = excluded.speed,
    accuracy = excluded.accuracy,
    updated_at = now();

  select max(created_at) into v_last_history
  from public.ambulance_location_history
  where ambulance_id = p_ambulance_id;

  if v_last_history is null or v_last_history < now() - interval '30 seconds' then
    insert into public.ambulance_location_history (ambulance_id, lat, lng, heading, speed, accuracy)
    values (p_ambulance_id, p_lat, p_lng, p_heading, p_speed, p_accuracy);
  end if;
end;
$$;

create or replace function public.mark_stale_ambulances_offline()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_minutes integer := 10;
begin
  select coalesce(
    nullif(value ->> 'minutes', '')::integer,
    nullif(value ->> 'ambulance_stale_minutes', '')::integer,
    nullif(value ->> 'stale_minutes', '')::integer,
    10
  )
  into v_minutes
  from public.settings
  where key = 'ambulance_stale_minutes';

  v_minutes := greatest(1, coalesce(v_minutes, 10));

  -- Only mark offline when the ambulance has ever reported live location.
  -- Ambulances that never share location are left untouched.
  update public.ambulances a
  set availability = 'offline', updated_at = now()
  where a.availability = 'available'
    and exists (
      select 1
      from public.ambulance_locations al
      where al.ambulance_id = a.id
        and al.updated_at < now() - make_interval(mins => v_minutes)
    );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.get_booking_by_token(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  if p_token is null or length(trim(p_token)) < 16 then
    return null;
  end if;

  select jsonb_build_object(
    'id', b.id,
    'tracking_token', b.tracking_token,
    'status', b.status,
    'customer_name', b.customer_name,
    'category', jsonb_build_object(
      'name', c.name,
      'description', c.description,
      'icon', c.icon
    ),
    'pickup', jsonb_build_object(
      'lat', b.pickup_lat,
      'lng', b.pickup_lng,
      'address', b.pickup_address
    ),
    'destination', jsonb_build_object(
      'name', coalesce(b.destination_text, h.name),
      'address', coalesce(b.destination_text, h.address),
      'lat', coalesce(b.destination_lat, h.lat),
      'lng', coalesce(b.destination_lng, h.lng)
    ),
    'distance_km', b.distance_km,
    'estimated_fare', b.estimated_fare,
    'booking_fee', b.booking_fee,
    'search', jsonb_build_object(
      'radius_km', b.search_radius_km,
      'started_at', b.search_started_at
    ),
    'timestamps', jsonb_build_object(
      'created_at', b.created_at,
      'accepted_at', b.accepted_at,
      'on_the_way_at', b.on_the_way_at,
      'arrived_at', b.arrived_at,
      'picked_up_at', b.picked_up_at,
      'completed_at', b.completed_at,
      'cancelled_at', b.cancelled_at
    ),
    'responder', case
      when r.id is null then null
      else jsonb_build_object(
        'name', rp.full_name,
        'phone', rp.phone,
        'vehicle_number', r.vehicle_number,
        'status', r.status
      )
    end,
    'vendor', case
      when v.id is null then null
      else jsonb_build_object(
        'business_name', v.business_name,
        'phone', v.phone
      )
    end,
    'ambulance', case
      when a.id is null then null
      else jsonb_build_object(
        'vehicle_number', a.vehicle_number,
        'model', a.model,
        'driver_name', a.driver_name,
        'driver_phone', a.driver_phone
      )
    end,
    'ambulance_location', case
      when a.id is null then null
      when b.status not in ('accepted', 'on_the_way', 'arrived', 'picked_up') then null
      else (
        select jsonb_build_object(
          'lat', al.lat,
          'lng', al.lng,
          'heading', al.heading,
          'speed', al.speed,
          'updated_at', al.updated_at
        )
        from public.ambulance_locations al
        where al.ambulance_id = a.id
      )
    end,
    'payment', (
      select jsonb_build_object(
        'status', pm.status,
        'amount', pm.amount,
        'razorpay_payment_id', pm.razorpay_payment_id,
        'created_at', pm.created_at
      )
      from public.payments pm
      where pm.booking_id = b.id
      order by pm.created_at desc
      limit 1
    )
  )
  into v_result
  from public.bookings b
  join public.ambulance_categories c on c.id = b.category_id
  left join public.hospitals h on h.id = b.hospital_id
  left join public.responders r on r.id = b.assigned_responder_id
  left join public.profiles rp on rp.id = r.profile_id
  left join public.vendors v on v.id = b.assigned_vendor_id
  left join public.ambulances a on a.id = b.assigned_ambulance_id
  where b.tracking_token = p_token;

  return v_result;
end;
$$;

revoke all on function public.find_nearby_vendor_ambulances(uuid, double precision, integer) from public, anon, authenticated;
grant execute on function public.find_nearby_vendor_ambulances(uuid, double precision, integer) to service_role;

revoke all on function public.accept_booking_by_vendor(uuid, uuid, uuid) from public, anon;
grant execute on function public.accept_booking_by_vendor(uuid, uuid, uuid) to authenticated, service_role;

revoke all on function public.update_trip_status_vendor(uuid, public.booking_status, uuid) from public, anon;
grant execute on function public.update_trip_status_vendor(uuid, public.booking_status, uuid) to authenticated, service_role;

revoke all on function public.upsert_ambulance_location(uuid, double precision, double precision, double precision, double precision, double precision) from public, anon;
grant execute on function public.upsert_ambulance_location(uuid, double precision, double precision, double precision, double precision, double precision) to authenticated, service_role;

revoke all on function public.mark_stale_ambulances_offline() from public, anon, authenticated;
grant execute on function public.mark_stale_ambulances_offline() to service_role;

revoke all on function public.get_booking_by_token(text) from public;
grant execute on function public.get_booking_by_token(text) to anon, authenticated, service_role;
