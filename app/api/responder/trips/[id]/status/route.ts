import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { tripStatusUpdateSchema, zodMessage } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const bookingIdSchema = z.string().uuid();

const rpcResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  status: z.string().optional()
});

function statusMessage(reason: string | undefined): string {
  switch (reason) {
    case 'invalid_transition':
      return 'That status change is not available right now.';
    case 'not_assigned':
      return 'This trip is not assigned to your ambulance.';
    case 'forbidden':
    case 'unauthorized':
      return 'You are not allowed to update this trip.';
    case 'not_found':
      return 'Trip not found.';
    default:
      return 'Could not update the trip.';
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const bookingId = bookingIdSchema.safeParse(params.id);
  if (!bookingId.success) {
    return NextResponse.json({ error: 'Invalid trip id.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = tripStatusUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const context = await getCurrentUser();
  if (!context) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  if (context.profile.role !== 'responder') {
    return NextResponse.json({ error: 'Driver access required.' }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: booking, error: bookingError } = await admin
    .from('bookings')
    .select('id, assigned_ambulance_id')
    .eq('id', bookingId.data)
    .maybeSingle();

  if (bookingError) {
    console.error('[driver] trip status lookup failed', {
      step: 'bookings.select',
      bookingId: bookingId.data,
      userId: context.user.id,
      message: bookingError.message,
      code: bookingError.code
    });
    return NextResponse.json({ error: 'Could not load the trip.' }, { status: 500 });
  }

  if (!booking?.assigned_ambulance_id) {
    return NextResponse.json({ error: 'This trip is not assigned to an ambulance.' }, { status: 404 });
  }

  const { data: ambulance, error: ambulanceError } = await admin
    .from('ambulances')
    .select('id, driver_profile_id')
    .eq('id', booking.assigned_ambulance_id)
    .maybeSingle();

  if (ambulanceError) {
    console.error('[driver] ambulance lookup failed', {
      step: 'ambulances.select',
      bookingId: bookingId.data,
      userId: context.user.id,
      message: ambulanceError.message,
      code: ambulanceError.code
    });
    return NextResponse.json({ error: 'Could not load the trip.' }, { status: 500 });
  }

  if (!ambulance || ambulance.driver_profile_id !== context.user.id) {
    return NextResponse.json({ error: 'This trip is not assigned to you.' }, { status: 403 });
  }

  const { data, error } = await admin.rpc('update_trip_status_vendor', {
    p_booking_id: bookingId.data,
    p_new_status: parsed.data.status,
    p_actor_profile_id: context.user.id
  });

  if (error) {
    console.error('[driver] trip status update failed', {
      step: 'update_trip_status_vendor',
      bookingId: bookingId.data,
      userId: context.user.id,
      message: error.message,
      code: error.code
    });
    return NextResponse.json({ error: 'Could not update the trip.' }, { status: 500 });
  }

  const result = rpcResultSchema.safeParse(data);
  if (!result.success) {
    console.error('[driver] trip status response invalid', { bookingId: bookingId.data });
    return NextResponse.json({ error: 'Status response was invalid.' }, { status: 502 });
  }

  if (!result.data.ok) {
    return NextResponse.json(
      { error: statusMessage(result.data.reason), status: result.data.reason },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true, status: result.data.status ?? parsed.data.status });
}
