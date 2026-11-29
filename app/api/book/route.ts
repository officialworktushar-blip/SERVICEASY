import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { bookingCreateSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import { buildBookingQuote } from '@/src/lib/booking-quote';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

const createBookingResultSchema = z.object({
  booking_id: z.string().uuid(),
  tracking_token: z.string().min(16),
  status: z.literal('pending_payment'),
  booking_fee: z.coerce.number().nonnegative(),
  estimated_fare: z.coerce.number().nonnegative()
});

export async function POST(request: Request) {
  const rate = await rateLimit(`book:${clientIp(request)}`, 8, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many booking attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = bookingCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) },
      { status: 400 }
    );
  }

  const values = parsed.data;
  const quoteResult = await buildBookingQuote({ ...values, pickupText: values.pickupAddress });
  if (!quoteResult.ok) {
    return NextResponse.json({ error: quoteResult.error }, { status: quoteResult.status });
  }

  const quote = quoteResult.quote;
  const supabase = createClient();
  const { data, error } = await supabase.rpc('create_booking', {
    p_customer_name: values.customerName,
    p_customer_phone: values.customerPhone,
    p_category_id: values.categoryId,
    p_pickup_lat: values.pickupLat,
    p_pickup_lng: values.pickupLng,
    p_pickup_address: values.pickupAddress,
    p_hospital_id: values.hospitalId ?? null,
    p_destination_text: quote.destinationText,
    p_destination_lat: quote.destination.lat,
    p_destination_lng: quote.destination.lng,
    p_distance_km: quote.distanceKm,
    p_estimated_fare: quote.estimatedFare,
    p_booking_fee: quote.bookingFee
  });

  if (error) return NextResponse.json({ error: 'Could not create the booking.' }, { status: 500 });

  const result = createBookingResultSchema.safeParse(data);
  if (!result.success) {
    return NextResponse.json({ error: 'Booking response was invalid.' }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    bookingId: result.data.booking_id,
    trackingToken: result.data.tracking_token,
    status: result.data.status,
    quote
  });
}
