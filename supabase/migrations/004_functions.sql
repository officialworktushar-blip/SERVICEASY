create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_responder()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid() and role in ('responder', 'admin')
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'profiles',
    'ambulance_categories',
    'responders',
    'ambulances',
    'hospitals',
    'bookings',
    'payments',
    'refunds',
    'settings'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', target_table);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      target_table
    );
  end loop;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  requested_role text := coalesce(new.raw_user_meta_data ->> 'role', 'customer');
  resolved_role public.user_role := 'customer';
begin
  if requested_role in ('customer', 'responder', 'admin') then
    resolved_role := requested_role::public.user_role;
  end if;

  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    resolved_role,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(coalesce(new.phone, new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do update
  set
    full_name = coalesce(public.profiles.full_name, excluded.full_name),
    phone = coalesce(public.profiles.phone, excluded.phone),
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  insert into public.rate_limits as rl (key, count, window_start)
  values (p_key, 1, now())
  on conflict (key) do update
  set
    count = case
      when rl.window_start < now() - make_interval(secs => p_window_seconds) then 1
      else rl.count + 1
    end,
    window_start = case
      when rl.window_start < now() - make_interval(secs => p_window_seconds) then now()
      else rl.window_start
    end
  returning rl.count into v_count;

  return v_count <= p_limit;
end;
$$;

create or replace function public.get_hospitals_near(
  p_lat double precision,
  p_lng double precision,
  p_limit integer default 20
)
returns table (
  id uuid,
  name text,
  address text,
  phone text,
  type text,
  emergency_available boolean,
  lat double precision,
  lng double precision,
  distance_km numeric
)
language sql
stable
set search_path = public, pg_temp
as $$
  select
    h.id,
    h.name,
    h.address,
    h.phone,
    h.type,
    h.emergency_available,
    h.lat,
    h.lng,
    round((ST_Distance(h.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) / 1000.0)::numeric, 2) as distance_km
  from public.hospitals h
  where h.is_active
  order by h.location <-> ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
  limit greatest(1, least(p_limit, 100));
$$;

create or replace function public.find_nearby_responders(
  p_booking_id uuid,
  p_radius_km numeric,
  p_limit integer default 5
)
returns table (
  responder_id uuid,
  distance_km numeric,
  lat double precision,
  lng double precision
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    r.id as responder_id,
    round((ST_Distance(loc.location, b.pickup_location) / 1000.0)::numeric, 2) as distance_km,
    loc.lat,
    loc.lng
  from public.bookings b
  join public.responders r
    on r.category_id = b.category_id
   and r.approval_status = 'approved'
   and r.status = 'available'
  join public.responder_locations loc
    on loc.responder_id = r.id
   and loc.updated_at >= now() - interval '60 seconds'
  where b.id = p_booking_id
    and b.status = 'searching'
    and ST_DWithin(loc.location, b.pickup_location, p_radius_km * 1000.0)
    and not exists (
      select 1
      from public.booking_requests br
      where br.booking_id = p_booking_id
        and br.responder_id = r.id
    )
  order by ST_Distance(loc.location, b.pickup_location)
  limit greatest(1, least(p_limit, 30));
$$;

create or replace function public.accept_booking(
  p_booking_id uuid,
  p_responder_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_request_id uuid;
  v_updated_responder uuid;
begin
  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.status <> 'searching' or v_booking.assigned_responder_id is not null then
    return false;
  end if;

  select br.id into v_request_id
  from public.booking_requests br
  where br.booking_id = p_booking_id
    and br.responder_id = p_responder_id
    and br.status = 'sent'
  for update;

  if not found then
    return false;
  end if;

  begin
    update public.responders
    set status = 'busy', updated_at = now()
    where id = p_responder_id
      and approval_status = 'approved'
      and status = 'available'
    returning id into v_updated_responder;

    if v_updated_responder is null then
      raise exception 'responder is not available';
    end if;

    update public.bookings
    set
      status = 'accepted',
      assigned_responder_id = p_responder_id,
      accepted_at = now(),
      updated_at = now()
    where id = p_booking_id
      and status = 'searching'
      and assigned_responder_id is null;

    if not found then
      raise exception 'booking was already accepted';
    end if;

    update public.booking_requests
    set status = 'cancelled', responded_at = now()
    where booking_id = p_booking_id
      and id <> v_request_id
      and status = 'sent';

    update public.booking_requests
    set status = 'accepted', responded_at = now()
    where id = v_request_id;

    return true;
  exception when others then
    return false;
  end;
end;
$$;

create or replace function public.update_trip_status(
  p_booking_id uuid,
  p_new_status text,
  p_responder_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_caller_responder_id uuid;
  v_new public.booking_status;
  v_allowed boolean := false;
begin
  begin
    v_new := p_new_status::public.booking_status;
  exception when others then
    return false;
  end;

  select id into v_caller_responder_id
  from public.responders
  where profile_id = auth.uid();

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    return false;
  end if;

  if not public.is_admin() then
    if v_caller_responder_id is null
       or v_booking.assigned_responder_id is null
       or v_booking.assigned_responder_id <> coalesce(p_responder_id, v_caller_responder_id) then
      return false;
    end if;
  end if;

  v_allowed := case
    when v_booking.status = 'accepted' and v_new = 'on_the_way' then true
    when v_booking.status = 'on_the_way' and v_new = 'arrived' then true
    when v_booking.status = 'arrived' and v_new = 'picked_up' then true
    when v_booking.status = 'picked_up' and v_new = 'completed' then true
    when v_booking.status in ('accepted', 'on_the_way', 'arrived', 'picked_up') and v_new = 'cancelled' then true
    when public.is_admin() and v_booking.status in ('pending_payment', 'searching') and v_new = 'cancelled' then true
    else false
  end;

  if not v_allowed then
    return false;
  end if;

  begin
    update public.bookings
    set
      status = v_new,
      accepted_at = case when v_new = 'accepted' then now() else accepted_at end,
      on_the_way_at = case when v_new = 'on_the_way' then now() else on_the_way_at end,
      arrived_at = case when v_new = 'arrived' then now() else arrived_at end,
      picked_up_at = case when v_new = 'picked_up' then now() else picked_up_at end,
      completed_at = case when v_new = 'completed' then now() else completed_at end,
      cancelled_at = case when v_new = 'cancelled' then now() else cancelled_at end,
      updated_at = now()
    where id = p_booking_id;

    if v_new in ('completed', 'cancelled') and v_booking.assigned_responder_id is not null then
      update public.responders
      set status = 'available', updated_at = now()
      where id = v_booking.assigned_responder_id;
    end if;

    return true;
  exception when others then
    return false;
  end;
end;
$$;

create or replace function public.upsert_responder_location(
  p_lat double precision,
  p_lng double precision,
  p_heading double precision default null,
  p_speed double precision default null,
  p_accuracy double precision default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_responder_id uuid;
begin
  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lng < -180 or p_lng > 180 then
    return false;
  end if;

  select id into v_responder_id
  from public.responders
  where profile_id = auth.uid()
    and approval_status = 'approved'
    and status in ('available', 'busy');

  if not found then
    return false;
  end if;

  insert into public.responder_locations as loc (responder_id, lat, lng, heading, speed, accuracy, updated_at)
  values (v_responder_id, p_lat, p_lng, p_heading, p_speed, p_accuracy, now())
  on conflict (responder_id) do update
  set
    lat = excluded.lat,
    lng = excluded.lng,
    heading = excluded.heading,
    speed = excluded.speed,
    accuracy = excluded.accuracy,
    updated_at = now();

  insert into public.responder_location_history (responder_id, lat, lng, heading, speed, accuracy)
  values (v_responder_id, p_lat, p_lng, p_heading, p_speed, p_accuracy);

  update public.responders
  set last_seen_at = now(), updated_at = now()
  where id = v_responder_id;

  return true;
end;
$$;

create or replace function public.mark_stale_responders_offline()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  update public.responders
  set status = 'offline', updated_at = now()
  where status in ('available', 'busy')
    and (last_seen_at is null or last_seen_at < now() - interval '60 seconds');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.create_booking(
  p_customer_name text,
  p_customer_phone text,
  p_category_id uuid,
  p_pickup_lat double precision,
  p_pickup_lng double precision,
  p_pickup_address text,
  p_hospital_id uuid default null,
  p_destination_text text default null,
  p_destination_lat double precision default null,
  p_destination_lng double precision default null,
  p_distance_km numeric default 0,
  p_estimated_fare numeric default 0,
  p_booking_fee numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_category public.ambulance_categories%rowtype;
  v_hospital public.hospitals%rowtype;
  v_destination_text text;
  v_destination_lat double precision;
  v_destination_lng double precision;
  v_booking_id uuid;
  v_token text;
begin
  select * into v_category
  from public.ambulance_categories
  where id = p_category_id and is_active = true and is_enquiry_only = false;

  if not found then
    raise exception 'Selected ambulance category is not bookable';
  end if;

  if coalesce(trim(p_customer_name), '') = ''
     or coalesce(trim(p_customer_phone), '') = ''
     or coalesce(trim(p_pickup_address), '') = '' then
    raise exception 'Customer name, phone and pickup address are required';
  end if;

  v_destination_text := nullif(trim(coalesce(p_destination_text, '')), '');
  v_destination_lat := p_destination_lat;
  v_destination_lng := p_destination_lng;

  if p_hospital_id is not null then
    select * into v_hospital
    from public.hospitals
    where id = p_hospital_id and is_active = true;

    if not found then
      raise exception 'Selected hospital is not available';
    end if;

    v_destination_lat := coalesce(v_destination_lat, v_hospital.lat);
    v_destination_lng := coalesce(v_destination_lng, v_hospital.lng);
    v_destination_text := coalesce(v_destination_text, v_hospital.name || ', ' || v_hospital.address);
  end if;

  if v_destination_text is null then
    raise exception 'Destination is required';
  end if;

  insert into public.bookings (
    customer_id,
    customer_name,
    customer_phone,
    category_id,
    pickup_lat,
    pickup_lng,
    pickup_address,
    hospital_id,
    destination_text,
    destination_lat,
    destination_lng,
    distance_km,
    estimated_fare,
    booking_fee,
    status
  )
  values (
    auth.uid(),
    trim(p_customer_name),
    trim(p_customer_phone),
    p_category_id,
    p_pickup_lat,
    p_pickup_lng,
    trim(p_pickup_address),
    p_hospital_id,
    v_destination_text,
    v_destination_lat,
    v_destination_lng,
    greatest(0, coalesce(p_distance_km, 0)),
    greatest(0, coalesce(p_estimated_fare, 0)),
    greatest(0, coalesce(p_booking_fee, 0)),
    'pending_payment'
  )
  returning id, tracking_token into v_booking_id, v_token;

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'tracking_token', v_token,
    'status', 'pending_payment',
    'booking_fee', greatest(0, coalesce(p_booking_fee, 0)),
    'estimated_fare', greatest(0, coalesce(p_estimated_fare, 0))
  );
end;
$$;

create or replace function public.confirm_booking_payment(
  p_booking_id uuid,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount numeric,
  p_raw jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing_payment_id uuid;
  v_tracking_token text;
begin
  select tracking_token into v_tracking_token
  from public.bookings
  where id = p_booking_id;

  if not found then
    raise exception 'Booking not found';
  end if;

  select id into v_existing_payment_id
  from public.payments
  where razorpay_order_id = p_razorpay_order_id;

  if found then
    return jsonb_build_object(
      'booking_id', p_booking_id,
      'tracking_token', v_tracking_token,
      'status', 'already_recorded'
    );
  end if;

  insert into public.payments (
    booking_id,
    razorpay_order_id,
    razorpay_payment_id,
    amount,
    status,
    raw
  )
  values (
    p_booking_id,
    p_razorpay_order_id,
    p_razorpay_payment_id,
    greatest(0, coalesce(p_amount, 0)),
    'paid',
    coalesce(p_raw, '{}'::jsonb)
  );

  update public.bookings
  set
    status = 'searching',
    search_started_at = now(),
    updated_at = now()
  where id = p_booking_id
    and status = 'pending_payment';

  if not found then
    raise exception 'Booking cannot be activated from its current status';
  end if;

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'tracking_token', v_tracking_token,
    'status', 'searching'
  );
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
  where b.tracking_token = p_token;

  return v_result;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

revoke all on function public.confirm_booking_payment(uuid, text, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.confirm_booking_payment(uuid, text, text, numeric, jsonb) to service_role;

revoke all on function public.mark_stale_responders_offline() from public, anon, authenticated;
grant execute on function public.mark_stale_responders_offline() to service_role;

revoke all on function public.find_nearby_responders(uuid, numeric, integer) from public, anon, authenticated;
grant execute on function public.find_nearby_responders(uuid, numeric, integer) to service_role;

grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_responder() to anon, authenticated, service_role;
grant execute on function public.get_hospitals_near(double precision, double precision, integer) to anon, authenticated, service_role;
grant execute on function public.create_booking(text, text, uuid, double precision, double precision, text, uuid, text, double precision, double precision, numeric, numeric, numeric) to anon, authenticated;
grant execute on function public.get_booking_by_token(text) to anon, authenticated, service_role;
grant execute on function public.accept_booking(uuid, uuid) to authenticated, service_role;
grant execute on function public.update_trip_status(uuid, text, uuid) to authenticated, service_role;
grant execute on function public.upsert_responder_location(double precision, double precision, double precision, double precision, double precision) to authenticated, service_role;
