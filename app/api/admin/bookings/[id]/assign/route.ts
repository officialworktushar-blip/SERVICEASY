import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApi } from '@/lib/admin-api';
import { logAdminAction } from '@/lib/audit';
import { createAdminClient } from '@/lib/supabase/admin';
import { adminBookingAssignSchema, zodMessage } from '@/lib/validation';

const rpcResultSchema = z.object({
  ok: z.boolean(),
  status: z.string()
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const parsed = adminBookingAssignSchema.safeParse({ ...payload, bookingId: params.id });
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data, error } = parsed.data.mode === 'reassign'
    ? await supabase.rpc('admin_reassign_responder', {
        p_booking_id: parsed.data.bookingId,
        p_responder_id: parsed.data.responderId
      })
    : await supabase.rpc('admin_assign_responder', {
        p_booking_id: parsed.data.bookingId,
        p_responder_id: parsed.data.responderId
      });

  if (error) {
    console.error('[admin] booking assignment failed', { bookingId: parsed.data.bookingId });
    return NextResponse.json({ error: 'Could not update the assignment.' }, { status: 502 });
  }

  const result = rpcResultSchema.safeParse(data);
  if (!result.success) {
    return NextResponse.json({ error: 'Assignment response was invalid.' }, { status: 502 });
  }

  if (!result.data.ok) {
    const statusCode = result.data.status === 'unauthorized'
      ? 401
      : result.data.status === 'invalid_booking' || result.data.status === 'invalid_responder'
        ? 404
        : 409;
    return NextResponse.json(
      { error: 'This responder cannot be assigned to this booking.', status: result.data.status },
      { status: statusCode }
    );
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: auth.context.user.id,
      action: parsed.data.mode === 'reassign' ? 'reassign_responder' : 'assign_responder',
      entityType: 'booking',
      entityId: parsed.data.bookingId,
      changes: {
        responder_id: parsed.data.responderId,
        mode: parsed.data.mode,
        status: result.data.status
      }
    });
  } catch {
    auditWarning = true;
    console.error('[admin] assignment audit failed', { bookingId: parsed.data.bookingId });
  }

  return NextResponse.json({ ok: true, status: result.data.status, auditWarning });
}
