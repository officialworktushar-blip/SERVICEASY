drop function if exists public.upsert_responder_location(double precision, double precision, double precision, double precision, double precision);

create or replace function public.upsert_responder_location(
  p_lat double precision,
  p_lng double precision,
  p_heading double precision default null,
  p_speed double precision default null,
  p_accuracy double precision default null,
  p_record_history boolean default true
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

  if coalesce(p_record_history, true) then
    insert into public.responder_location_history (responder_id, lat, lng, heading, speed, accuracy)
    values (v_responder_id, p_lat, p_lng, p_heading, p_speed, p_accuracy);
  end if;

  update public.responders
  set last_seen_at = now(), updated_at = now()
  where id = v_responder_id;

  return true;
end;
$$;

create or replace function public.get_booking_live_location(p_token text)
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
    'responder_id', loc.responder_id,
    'lat', loc.lat,
    'lng', loc.lng,
    'heading', loc.heading,
    'speed', loc.speed,
    'updated_at', loc.updated_at
  )
  into v_result
  from public.bookings b
  join public.responder_locations loc on loc.responder_id = b.assigned_responder_id
  where b.tracking_token = trim(p_token)
    and b.status in ('accepted', 'on_the_way', 'arrived', 'picked_up');

  return v_result;
end;
$$;

create or replace function public.cancel_booking_by_token(
  p_token text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_refund_flagged boolean;
begin
  if p_token is null or length(trim(p_token)) < 16 then
    return jsonb_build_object('ok', false, 'status', 'invalid_token');
  end if;

  select * into v_booking
  from public.bookings
  where tracking_token = trim(p_token)
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid_token');
  end if;

  if v_booking.status not in ('pending_payment', 'searching') then
    return jsonb_build_object(
      'ok', false,
      'status', v_booking.status,
      'message', 'Contact support to cancel a booking after dispatch.'
    );
  end if;

  v_refund_flagged := v_booking.status = 'searching';

  update public.bookings
  set
    status = 'cancelled',
    cancelled_at = now(),
    cancellation_reason = left(trim(coalesce(p_reason, 'Cancelled by customer')), 300),
    refund_flagged = case when v_refund_flagged then true else refund_flagged end,
    updated_at = now()
  where id = v_booking.id;

  if v_booking.assigned_responder_id is not null then
    update public.responders
    set status = 'available', updated_at = now()
    where id = v_booking.assigned_responder_id
      and status = 'busy';
  end if;

  update public.booking_requests
  set status = 'cancelled', responded_at = now()
  where booking_id = v_booking.id
    and status = 'sent';

  return jsonb_build_object(
    'ok', true,
    'status', 'cancelled',
    'refund_flagged', v_refund_flagged
  );
end;
$$;

create or replace function public.admin_assign_responder(
  p_booking_id uuid,
  p_responder_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_responder public.responders%rowtype;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'status', 'unauthorized');
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking');
  end if;

  select * into v_responder
  from public.responders
  where id = p_responder_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid_responder');
  end if;

  if v_booking.status <> 'searching' then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking_status');
  end if;

  if v_responder.approval_status <> 'approved' or v_responder.status <> 'available' then
    return jsonb_build_object('ok', false, 'status', 'responder_unavailable');
  end if;

  if v_responder.category_id is null or v_responder.category_id <> v_booking.category_id then
    return jsonb_build_object('ok', false, 'status', 'category_mismatch');
  end if;

  begin
    update public.responders
    set status = 'busy', updated_at = now()
    where id = p_responder_id
      and approval_status = 'approved'
      and status = 'available';

    if not found then
      return jsonb_build_object('ok', false, 'status', 'responder_unavailable');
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
      return jsonb_build_object('ok', false, 'status', 'invalid_booking_status');
    end if;

    update public.booking_requests
    set status = 'cancelled', responded_at = now()
    where booking_id = p_booking_id
      and status = 'sent';

    return jsonb_build_object('ok', true, 'status', 'accepted');
  exception when others then
    return jsonb_build_object('ok', false, 'status', 'assignment_failed');
  end;
end;
$$;

create or replace function public.broadcast_booking_location()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token text;
  v_old jsonb := '{}'::jsonb;
begin
  if tg_op = 'UPDATE' then
    v_old := jsonb_build_object(
      'responder_id', old.responder_id,
      'lat', old.lat,
      'lng', old.lng,
      'heading', old.heading,
      'speed', old.speed,
      'updated_at', old.updated_at
    );
  end if;

  for v_token in
    select b.tracking_token
    from public.bookings b
    where b.assigned_responder_id = new.responder_id
      and b.status in ('accepted', 'on_the_way', 'arrived', 'picked_up')
  loop
    perform realtime.broadcast_changes(
      'booking:' || v_token,
      tg_op,
      tg_op,
      'responder_locations',
      'public',
      jsonb_build_object(
        'responder_id', new.responder_id,
        'lat', new.lat,
        'lng', new.lng,
        'heading', new.heading,
        'speed', new.speed,
        'updated_at', new.updated_at
      ),
      v_old,
      'private'
    );
  end loop;

  return null;
end;
$$;

create or replace function public.broadcast_booking_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform realtime.broadcast_changes(
    'booking:' || new.tracking_token,
    'UPDATE',
    'UPDATE',
    'bookings',
    'public',
    jsonb_build_object(
      'status', new.status,
      'timestamps', jsonb_build_object(
        'created_at', new.created_at,
        'accepted_at', new.accepted_at,
        'on_the_way_at', new.on_the_way_at,
        'arrived_at', new.arrived_at,
        'picked_up_at', new.picked_up_at,
        'completed_at', new.completed_at,
        'cancelled_at', new.cancelled_at
      )
    ),
    jsonb_build_object(
      'status', old.status,
      'timestamps', jsonb_build_object(
        'created_at', old.created_at,
        'accepted_at', old.accepted_at,
        'on_the_way_at', old.on_the_way_at,
        'arrived_at', old.arrived_at,
        'picked_up_at', old.picked_up_at,
        'completed_at', old.completed_at,
        'cancelled_at', old.cancelled_at
      )
    ),
    'private'
  );

  return null;
end;
$$;

drop trigger if exists broadcast_booking_location on public.responder_locations;
create trigger broadcast_booking_location
  after insert or update on public.responder_locations
  for each row execute function public.broadcast_booking_location();

drop trigger if exists broadcast_booking_status on public.bookings;
create trigger broadcast_booking_status
  after update on public.bookings
  for each row execute function public.broadcast_booking_status();

drop policy if exists "booking_token_broadcasts" on realtime.messages;
create policy "booking_token_broadcasts" on realtime.messages
  for select to anon, authenticated
  using (topic like 'booking:%');

grant select on realtime.messages to anon, authenticated;

revoke all on function public.upsert_responder_location(double precision, double precision, double precision, double precision, double precision, boolean) from public;
grant execute on function public.upsert_responder_location(double precision, double precision, double precision, double precision, double precision, boolean) to authenticated, service_role;

revoke all on function public.get_booking_live_location(text) from public;
grant execute on function public.get_booking_live_location(text) to anon, authenticated, service_role;

revoke all on function public.cancel_booking_by_token(text, text) from public;
grant execute on function public.cancel_booking_by_token(text, text) to anon, authenticated, service_role;

revoke all on function public.admin_assign_responder(uuid, uuid) from public, anon;
grant execute on function public.admin_assign_responder(uuid, uuid) to authenticated, service_role;
