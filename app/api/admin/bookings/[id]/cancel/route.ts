import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApi } from '@/lib/admin-api';
import { logAdminAction } from '@/lib/audit';
import { createAdminClient } from '@/lib/supabase/admin';
import { adminBookingCancelSchema, zodMessage } from '@/lib/validation';

const rpcResultSchema = z.object({
  ok: z.boolean(),
  status: z.string(),
  refund_flagged: z.boolean().optional()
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
  const parsed = adminBookingCancelSchema.safeParse({ ...payload, bookingId: params.id });
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc('admin_cancel_booking', {
    p_booking_id: parsed.data.bookingId,
    p_reason: parsed.data.reason
  });

  if (error) {
    console.error('[admin] booking cancellation failed', { bookingId: parsed.data.bookingId });
    return NextResponse.json({ error: 'Could not cancel the booking.' }, { status: 502 });
  }

  const result = rpcResultSchema.safeParse(data);
  if (!result.success) {
    return NextResponse.json({ error: 'Cancellation response was invalid.' }, { status: 502 });
  }

  if (!result.data.ok) {
    const statusCode = result.data.status === 'unauthorized'
      ? 401
      : result.data.status === 'invalid_booking'
        ? 404
        : 409;
    return NextResponse.json(
      { error: 'This booking cannot be cancelled.', status: result.data.status },
      { status: statusCode }
    );
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: auth.context.user.id,
      action: 'cancel_booking',
      entityType: 'booking',
      entityId: parsed.data.bookingId,
      changes: {
        reason: parsed.data.reason,
        status: result.data.status,
        refund_flagged: result.data.refund_flagged ?? false
      }
    });
  } catch {
    auditWarning = true;
    console.error('[admin] cancellation audit failed', { bookingId: parsed.data.bookingId });
  }

  return NextResponse.json({
    ok: true,
    status: result.data.status,
    refundFlagged: result.data.refund_flagged ?? false,
    auditWarning
  });
}
