create unique index if not exists payments_one_created_order_per_booking
  on public.payments (booking_id)
  where status = 'created';

create unique index if not exists refunds_razorpay_refund_id_key
  on public.refunds (razorpay_refund_id);

create or replace function public.record_razorpay_payment(
  p_order_id text,
  p_payment_id text,
  p_amount numeric,
  p_raw jsonb default '{}'::jsonb,
  p_failed boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments%rowtype;
  v_record_status text;
  v_dispatched boolean := false;
begin
  select * into v_payment
  from public.payments
  where razorpay_order_id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('status', 'unknown_order');
  end if;

  if p_amount <> v_payment.amount then
    return jsonb_build_object('status', 'amount_mismatch');
  end if;

  if p_failed then
    if v_payment.status <> 'created' then
      return jsonb_build_object('status', 'already_recorded', 'dispatch', 'none');
    end if;

    update public.payments
    set
      status = 'failed',
      razorpay_payment_id = p_payment_id,
      raw = coalesce(raw, '{}'::jsonb) || jsonb_build_object('paymentFailed', coalesce(p_raw, '{}'::jsonb)),
      updated_at = now()
    where id = v_payment.id;

    return jsonb_build_object('status', 'recorded', 'dispatch', 'none');
  end if;

  if v_payment.status in ('paid', 'refunded', 'partially_refunded') then
    v_record_status := 'already_recorded';
  else
    update public.payments
    set
      status = 'paid',
      razorpay_payment_id = p_payment_id,
      raw = coalesce(raw, '{}'::jsonb) || jsonb_build_object('paymentCaptured', coalesce(p_raw, '{}'::jsonb)),
      updated_at = now()
    where id = v_payment.id;
    v_record_status := 'recorded';
  end if;

  update public.bookings
  set
    status = 'searching',
    search_started_at = now(),
    updated_at = now()
  where id = v_payment.booking_id
    and status = 'pending_payment';

  v_dispatched := found;

  return jsonb_build_object(
    'status', v_record_status,
    'dispatch', case when v_dispatched then 'started' else 'already_started' end,
    'booking_id', v_payment.booking_id
  );
end;
$$;

revoke all on function public.record_razorpay_payment(text, text, numeric, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.record_razorpay_payment(text, text, numeric, jsonb, boolean) to service_role;
