import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { tripStatusUpdateSchema, zodMessage } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const bookingIdSchema = z.string().uuid();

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
  if (!context.responder) {
    return NextResponse.json({ error: 'Responder access required.' }, { status: 403 });
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc('update_trip_status', {
    p_booking_id: bookingId.data,
    p_new_status: parsed.data.status,
    p_responder_id: context.responder.id
  });

  if (error) {
    console.error('[responder] trip status update failed', { bookingId: bookingId.data });
    return NextResponse.json({ error: 'Could not update the trip.' }, { status: 500 });
  }

  if (data !== true) {
    return NextResponse.json(
      { error: 'That status change is not available right now.' },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true, status: parsed.data.status });
}
