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
  v_status text := 'assignment_failed';
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then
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
      v_status := 'responder_unavailable';
      raise exception 'responder_unavailable';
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
      v_status := 'invalid_booking_status';
      raise exception 'invalid_booking_status';
    end if;

    insert into public.booking_requests (
      booking_id, responder_id, status, distance_km, sent_at, responded_at
    )
    values (p_booking_id, p_responder_id, 'accepted', 0, now(), now())
    on conflict (booking_id, responder_id)
    do update set status = 'accepted', responded_at = now();

    update public.booking_requests
    set status = 'cancelled', responded_at = now()
    where booking_id = p_booking_id
      and responder_id <> p_responder_id
      and status = 'sent';

    return jsonb_build_object('ok', true, 'status', 'accepted');
  exception when others then
    return jsonb_build_object('ok', false, 'status', v_status);
  end;
end;
$$;

create or replace function public.admin_reassign_responder(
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
  v_status text := 'reassignment_failed';
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then
    return jsonb_build_object('ok', false, 'status', 'unauthorized');
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking');
  end if;

  if v_booking.assigned_responder_id = p_responder_id then
    return jsonb_build_object('ok', true, 'status', 'already_assigned');
  end if;

  if v_booking.status not in ('accepted', 'on_the_way', 'arrived') then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking_status');
  end if;

  if v_booking.assigned_responder_id is null then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking_status');
  end if;

  select * into v_responder
  from public.responders
  where id = p_responder_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid_responder');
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
      v_status := 'responder_unavailable';
      raise exception 'responder_unavailable';
    end if;

    update public.bookings
    set assigned_responder_id = p_responder_id, updated_at = now()
    where id = p_booking_id
      and assigned_responder_id = v_booking.assigned_responder_id
      and status in ('accepted', 'on_the_way', 'arrived');

    if not found then
      v_status := 'invalid_booking_status';
      raise exception 'invalid_booking_status';
    end if;

    update public.responders
    set status = 'available', updated_at = now()
    where id = v_booking.assigned_responder_id;

    update public.booking_requests
    set status = 'cancelled', responded_at = now()
    where booking_id = p_booking_id
      and responder_id = v_booking.assigned_responder_id
      and status in ('sent', 'accepted');

    insert into public.booking_requests (
      booking_id, responder_id, status, distance_km, sent_at, responded_at
    )
    values (p_booking_id, p_responder_id, 'accepted', 0, now(), now())
    on conflict (booking_id, responder_id)
    do update set status = 'accepted', responded_at = now();

    return jsonb_build_object('ok', true, 'status', 'reassigned');
  exception when others then
    return jsonb_build_object('ok', false, 'status', v_status);
  end;
end;
$$;

create or replace function public.admin_cancel_booking(
  p_booking_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_refund_flagged boolean := false;
  v_status text := 'cancellation_failed';
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then
    return jsonb_build_object('ok', false, 'status', 'unauthorized');
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking');
  end if;

  if v_booking.status in ('cancelled', 'no_ambulance_found') then
    return jsonb_build_object('ok', true, 'status', 'already_cancelled');
  end if;

  if v_booking.status not in ('pending_payment', 'searching', 'accepted', 'on_the_way', 'arrived', 'picked_up') then
    return jsonb_build_object('ok', false, 'status', 'invalid_booking_status');
  end if;

  select exists (
    select 1
    from public.payments
    where booking_id = p_booking_id
      and status in ('paid', 'partially_refunded')
  ) into v_refund_flagged;

  begin
    update public.bookings
    set
      status = 'cancelled',
      cancelled_at = now(),
      cancellation_reason = p_reason,
      refund_flagged = v_refund_flagged,
      updated_at = now()
    where id = p_booking_id;

    if not found then
      v_status := 'invalid_booking_status';
      raise exception 'invalid_booking_status';
    end if;

    if v_booking.assigned_responder_id is not null then
      update public.responders
      set status = 'available', updated_at = now()
      where id = v_booking.assigned_responder_id;
    end if;

    update public.booking_requests
    set status = 'cancelled', responded_at = now()
    where booking_id = p_booking_id
      and status = 'sent';

    return jsonb_build_object(
      'ok', true,
      'status', 'cancelled',
      'refund_flagged', v_refund_flagged
    );
  exception when others then
    return jsonb_build_object('ok', false, 'status', v_status);
  end;
end;
$$;

alter table public.refunds add column if not exists idempotency_key text;

create unique index if not exists refunds_idempotency_key_key
on public.refunds (idempotency_key)
where idempotency_key is not null;

create or replace function public.admin_claim_refund(
  p_payment_id uuid,
  p_amount numeric,
  p_reason text,
  p_idempotency_key text
)
returns table (
  id uuid,
  payment_id uuid,
  booking_id uuid,
  amount numeric,
  reason text,
  status text,
  razorpay_refund_id text,
  idempotency_key text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing public.refunds%rowtype;
  v_payment public.payments%rowtype;
  v_refund public.refunds%rowtype;
  v_total numeric(10,2) := 0;
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'unauthorized';
  end if;

  if p_idempotency_key is null or p_amount <= 0 then
    raise exception 'invalid_refund_claim';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_payment_id::text));

  select * into v_existing
  from public.refunds
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.payment_id <> p_payment_id or v_existing.amount <> p_amount then
      raise exception 'idempotency_key_conflict';
    end if;

    return query
    select
      v_existing.id,
      v_existing.payment_id,
      v_existing.booking_id,
      v_existing.amount,
      v_existing.reason,
      v_existing.status,
      v_existing.razorpay_refund_id,
      v_existing.idempotency_key;
    return;
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.status not in ('paid', 'partially_refunded') then
    raise exception 'payment_invalid_state';
  end if;

  select coalesce(sum(amount), 0) into v_total
  from public.refunds
  where payment_id = p_payment_id
    and status in ('processed', 'pending');

  if v_total + p_amount > v_payment.amount then
    raise exception 'refund_exceeds_remaining';
  end if;

  insert into public.refunds (
    payment_id, booking_id, amount, reason, status, razorpay_refund_id, idempotency_key
  )
  values (
    v_payment.id, v_payment.booking_id, p_amount, p_reason, 'pending', null, p_idempotency_key
  )
  returning * into v_refund;

  return query
  select
    v_refund.id,
    v_refund.payment_id,
    v_refund.booking_id,
    v_refund.amount,
    v_refund.reason,
    v_refund.status,
    v_refund.razorpay_refund_id,
    v_refund.idempotency_key;
end;
$$;

revoke all on function public.admin_assign_responder(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_assign_responder(uuid, uuid) to service_role;

revoke all on function public.admin_reassign_responder(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_reassign_responder(uuid, uuid) to service_role;

revoke all on function public.admin_cancel_booking(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_cancel_booking(uuid, text) to service_role;

revoke all on function public.admin_claim_refund(uuid, numeric, text, text) from public, anon, authenticated;
grant execute on function public.admin_claim_refund(uuid, numeric, text, text) to service_role;
