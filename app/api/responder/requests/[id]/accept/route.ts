import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { requestStatusValues } from '@/lib/enums';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const requestIdSchema = z.string().uuid();
const requestRowSchema = z.object({
  id: z.string().uuid(),
  booking_id: z.string().uuid(),
  responder_id: z.string().uuid(),
  status: z.enum(requestStatusValues),
  expires_at: z.string().nullable()
});

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const requestId = requestIdSchema.safeParse(params.id);
  if (!requestId.success) {
    return NextResponse.json({ error: 'Invalid request id.' }, { status: 400 });
  }

  const context = await getCurrentUser();
  if (!context) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  if (!context.responder) {
    return NextResponse.json({ error: 'Responder access required.' }, { status: 403 });
  }

  const supabase = createClient();
  const { data: row, error: rowError } = await supabase
    .from('booking_requests')
    .select('id, booking_id, responder_id, status, expires_at')
    .eq('id', requestId.data)
    .maybeSingle();

  if (rowError) {
    return NextResponse.json({ error: 'Could not load the request.' }, { status: 500 });
  }

  const parsedRow = requestRowSchema.safeParse(row);
  if (!parsedRow.success) {
    return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
  }

  if (parsedRow.data.responder_id !== context.responder.id) {
    return NextResponse.json({ error: 'This request is not assigned to you.' }, { status: 403 });
  }

  if (parsedRow.data.status !== 'sent') {
    const message =
      parsedRow.data.status === 'accepted' || parsedRow.data.status === 'cancelled'
        ? 'Another ambulance accepted'
        : 'This request is no longer available.';

    return NextResponse.json({ error: message, status: parsedRow.data.status }, { status: 409 });
  }

  if (parsedRow.data.expires_at && Date.parse(parsedRow.data.expires_at) <= Date.now()) {
    return NextResponse.json({ error: 'This request expired.', status: 'expired' }, { status: 409 });
  }

  const { data, error } = await supabase.rpc('accept_booking', {
    p_booking_id: parsedRow.data.booking_id,
    p_responder_id: context.responder.id
  });

  if (error) {
    console.error('[responder] accept failed', { requestId: requestId.data });
    return NextResponse.json({ error: 'Could not accept this request.' }, { status: 500 });
  }

  if (data !== true) {
    const { data: competing } = await supabase
      .from('booking_requests')
      .select('id')
      .eq('booking_id', parsedRow.data.booking_id)
      .eq('status', 'accepted');

    return NextResponse.json(
      {
        error: competing?.length ? 'Another ambulance accepted' : 'This request is no longer available.',
        status: competing?.length ? 'accepted' : 'cancelled'
      },
      { status: 409 }
    );
  }

  return NextResponse.json({
    ok: true,
    bookingId: parsedRow.data.booking_id,
    redirectTo: `/responder/trip/${parsedRow.data.booking_id}`
  });
}
