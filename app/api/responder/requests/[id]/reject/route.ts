import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { requestStatusValues } from '@/lib/enums';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const requestIdSchema = z.string().uuid();
const requestRowSchema = z.object({
  id: z.string().uuid(),
  responder_id: z.string().uuid(),
  status: z.enum(requestStatusValues)
});
const rejectResultSchema = z.object({
  ok: z.boolean(),
  status: z.string()
});

export async function POST(
  _request: Request,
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
    .select('id, responder_id, status')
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

  const { data, error } = await supabase.rpc('reject_booking_request', {
    p_request_id: requestId.data,
    p_responder_id: context.responder.id
  });

  if (error) {
    console.error('[responder] reject failed', { requestId: requestId.data });
    return NextResponse.json({ error: 'Could not reject this request.' }, { status: 500 });
  }

  const result = rejectResultSchema.safeParse(data);
  if (!result.success) {
    return NextResponse.json({ error: 'Reject response was invalid.' }, { status: 502 });
  }

  if (!result.data.ok) {
    const message =
      result.data.status === 'already_taken'
        ? 'Another ambulance accepted'
        : 'This request is no longer available.';

    return NextResponse.json({ error: message, status: result.data.status }, { status: 409 });
  }

  return NextResponse.json({ ok: true, status: result.data.status });
}
