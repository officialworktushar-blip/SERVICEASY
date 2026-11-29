create index if not exists booking_requests_booking_status_expiry_idx
  on public.booking_requests (booking_id, status, expires_at);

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
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_stale_seconds integer := 60;
begin
  select nullif(value ->> 'seconds', '')::integer
  into v_stale_seconds
  from public.settings
  where key = 'responder_stale_timeout';

  v_stale_seconds := greatest(1, coalesce(v_stale_seconds, 60));

  return query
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
   and loc.updated_at >= now() - make_interval(secs => v_stale_seconds)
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
end;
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
  v_caller_responder_id uuid;
begin
  select id into v_caller_responder_id
  from public.responders
  where profile_id = auth.uid();

  if auth.uid() is not null
     and (v_caller_responder_id is null or v_caller_responder_id <> p_responder_id) then
    return false;
  end if;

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
    and (br.expires_at is null or br.expires_at > now())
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
       or v_booking.assigned_responder_id <> v_caller_responder_id then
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

drop function if exists public.mark_stale_responders_offline();

create or replace function public.mark_stale_responders_offline(p_seconds integer default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_seconds integer := 60;
begin
  select nullif(value ->> 'seconds', '')::integer
  into v_seconds
  from public.settings
  where key = 'responder_stale_timeout';

  v_seconds := greatest(1, coalesce(p_seconds, v_seconds, 60));

  update public.responders
  set status = 'offline', updated_at = now()
  where status = 'available'
    and (last_seen_at is null or last_seen_at < now() - make_interval(secs => v_seconds));

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.reject_booking_request(
  p_request_id uuid,
  p_responder_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.booking_requests%rowtype;
  v_caller_responder_id uuid;
  v_booking_status public.booking_status;
begin
  select id into v_caller_responder_id
  from public.responders
  where profile_id = auth.uid();

  if v_caller_responder_id is null or v_caller_responder_id <> p_responder_id then
    return jsonb_build_object('ok', false, 'status', 'invalid_request');
  end if;

  select * into v_request
  from public.booking_requests
  where id = p_request_id
  for update;

  if not found or v_request.responder_id <> p_responder_id then
    return jsonb_build_object('ok', false, 'status', 'invalid_request');
  end if;

  select status into v_booking_status
  from public.bookings
  where id = v_request.booking_id;

  if v_booking_status is distinct from 'searching' then
    return jsonb_build_object('ok', false, 'status', 'already_taken');
  end if;

  if v_request.status <> 'sent' then
    return jsonb_build_object('ok', true, 'status', v_request.status);
  end if;

  if v_request.expires_at is not null and v_request.expires_at < now() then
    update public.booking_requests
    set status = 'expired'
    where id = p_request_id;

    return jsonb_build_object('ok', true, 'status', 'expired');
  end if;

  update public.booking_requests
  set status = 'rejected', responded_at = now()
  where id = p_request_id;

  return jsonb_build_object('ok', true, 'status', 'rejected');
end;
$$;

revoke all on function public.find_nearby_responders(uuid, numeric, integer) from public, anon, authenticated;
grant execute on function public.find_nearby_responders(uuid, numeric, integer) to service_role;

revoke all on function public.accept_booking(uuid, uuid) from public, anon;
grant execute on function public.accept_booking(uuid, uuid) to authenticated, service_role;

revoke all on function public.update_trip_status(uuid, text, uuid) from public, anon;
grant execute on function public.update_trip_status(uuid, text, uuid) to authenticated, service_role;

revoke all on function public.mark_stale_responders_offline(integer) from public, anon, authenticated;
grant execute on function public.mark_stale_responders_offline(integer) to service_role;

revoke all on function public.reject_booking_request(uuid, uuid) from public, anon;
grant execute on function public.reject_booking_request(uuid, uuid) to authenticated;
