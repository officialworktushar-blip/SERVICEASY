import { NextResponse } from 'next/server';
import { z } from 'zod';
import { publicEnv, serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { paymentOrderCreateSchema, razorpayOrderResponseSchema, zodMessage } from '@/lib/validation';
import { inrToPaise } from '@/src/lib/payments/amount';
import { getRazorpay } from '@/src/lib/payments/razorpay';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

const bookingResultSchema = z.object({
  id: z.string().uuid(),
  status: z.string(),
  booking_fee: z.coerce.number().nonnegative()
});

export async function POST(request: Request) {
  const rate = await rateLimit(`payments:create:${clientIp(request)}`, 12, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many payment attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = paymentOrderCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const keyId = publicEnv.razorpayKeyId || serverEnv().RAZORPAY_KEY_ID;

  const supabase = createClient();
  const { data, error: bookingError } = await supabase.rpc('get_booking_by_token', {
    p_token: parsed.data.trackingToken
  });
  if (bookingError) {
    console.error('[payments] order lookup failed', { step: 'booking' });
    return NextResponse.json({ error: 'Could not start the payment right now.' }, { status: 500 });
  }

  const bookingResult = bookingResultSchema.safeParse(data);
  if (!bookingResult.success) {
    return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  }

  if (bookingResult.data.status !== 'pending_payment') {
    return NextResponse.json({ error: 'This booking is no longer awaiting payment.' }, { status: 409 });
  }

  const admin = createAdminClient();
  const { data: existing, error: existingError } = await admin
    .from('payments')
    .select('id, razorpay_order_id, status, amount, currency')
    .eq('booking_id', bookingResult.data.id)
    .in('status', ['created', 'paid'])
    .order('created_at', { ascending: false });

  if (existingError) {
    console.error('[payments] order lookup failed', { step: 'payments' });
    return NextResponse.json({ error: 'Could not start the payment right now.' }, { status: 500 });
  }

  if (existing?.some((row) => row.status === 'paid')) {
    return NextResponse.json({ error: 'This booking has already been paid.' }, { status: 409 });
  }

  const reusable = existing?.find((row) => row.status === 'created');
  if (reusable) {
    return NextResponse.json({
      ok: true,
      orderId: reusable.razorpay_order_id,
      amountPaise: inrToPaise(reusable.amount),
      amountInr: reusable.amount,
      currency: reusable.currency,
      keyId,
      reused: true
    });
  }

  const amountInr = bookingResult.data.booking_fee;
  const amountPaise = inrToPaise(amountInr);
  if (amountPaise <= 0) {
    return NextResponse.json({ error: 'This booking has no payable booking fee.' }, { status: 409 });
  }

  let orderData: unknown;
  try {
    orderData = await getRazorpay().orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `booking_${bookingResult.data.id.replaceAll('-', '')}`,
      notes: {
        booking_id: bookingResult.data.id,
        tracking_token: parsed.data.trackingToken
      }
    });
  } catch {
    console.error('[payments] order creation failed', { step: 'razorpay' });
    return NextResponse.json({ error: 'Payment service is unavailable. Please try again.' }, { status: 502 });
  }

  const order = razorpayOrderResponseSchema.safeParse(orderData);
  if (!order.success || order.data.amount !== amountPaise || order.data.currency !== 'INR') {
    return NextResponse.json({ error: 'Payment service returned an invalid order.' }, { status: 502 });
  }

  const { error: insertError } = await admin.from('payments').upsert(
    {
      booking_id: bookingResult.data.id,
      razorpay_order_id: order.data.id,
      amount: amountInr,
      currency: 'INR',
      status: 'created',
      raw: order.data as unknown as Json
    },
    { onConflict: 'razorpay_order_id' }
  );

  if (insertError) {
    const { data: recovered } = await admin
      .from('payments')
      .select('razorpay_order_id, amount, currency')
      .eq('booking_id', bookingResult.data.id)
      .eq('status', 'created')
      .maybeSingle();

    if (recovered) {
      return NextResponse.json({
        ok: true,
        orderId: recovered.razorpay_order_id,
        amountPaise: inrToPaise(recovered.amount),
        amountInr: recovered.amount,
        currency: recovered.currency,
        keyId,
        reused: true
      });
    }

    console.error('[payments] order recording failed', { step: 'database' });
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    orderId: order.data.id,
    amountPaise: order.data.amount,
    amountInr,
    currency: order.data.currency,
    keyId,
    reused: false
  });
}
