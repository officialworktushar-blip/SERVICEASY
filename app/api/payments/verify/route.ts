import { NextResponse } from 'next/server';
import { z } from 'zod';
import { serverEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { paymentVerifySchema, zodMessage } from '@/lib/validation';
import { mergePaymentRaw } from '@/src/lib/payments/amount';
import { verifyHmacSha256 } from '@/src/lib/payments/signature';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

const bookingResultSchema = z.object({
  id: z.string().uuid(),
  status: z.string()
});

export async function POST(request: Request) {
  const rate = await rateLimit(`payments:verify:${clientIp(request)}`, 20, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = paymentVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  let keySecret: string;
  try {
    keySecret = serverEnv().RAZORPAY_KEY_SECRET;
  } catch {
    console.error('[payments] verification configuration missing');
    return NextResponse.json({ error: 'Payment verification is not configured.' }, { status: 500 });
  }

  const supabase = createClient();
  const { data, error: bookingError } = await supabase.rpc('get_booking_by_token', {
    p_token: parsed.data.trackingToken
  });
  if (bookingError) {
    console.error('[payments] verification lookup failed', { step: 'booking' });
    return NextResponse.json({ error: 'Could not verify the payment right now.' }, { status: 500 });
  }

  const bookingResult = bookingResultSchema.safeParse(data);
  if (!bookingResult.success) {
    return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .select('id, status, razorpay_order_id, raw')
    .eq('booking_id', bookingResult.data.id)
    .eq('razorpay_order_id', parsed.data.razorpay_order_id)
    .maybeSingle();

  if (paymentError) {
    console.error('[payments] verification lookup failed', { step: 'payment' });
    return NextResponse.json({ error: 'Could not verify the payment right now.' }, { status: 500 });
  }

  if (!payment) {
    return NextResponse.json({ error: 'Payment order not found.' }, { status: 404 });
  }

  const valid = verifyHmacSha256(
    `${payment.razorpay_order_id}|${parsed.data.razorpay_payment_id}`,
    parsed.data.razorpay_signature,
    keySecret
  );

  if (!valid) {
    return NextResponse.json({ error: 'Payment signature could not be verified.' }, { status: 400 });
  }

  const raw = mergePaymentRaw(payment.raw, {
    clientVerification: {
      paymentId: parsed.data.razorpay_payment_id,
      verifiedAt: new Date().toISOString()
    }
  });

  const { error: updateError } = await admin
    .from('payments')
    .update({ raw })
    .eq('id', payment.id);

  if (updateError) {
    console.error('[payments] verification update failed', { step: 'database' });
    return NextResponse.json({ error: 'Could not record the verification.' }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    status: 'verified',
    dispatch: 'pending_webhook'
  });
}
