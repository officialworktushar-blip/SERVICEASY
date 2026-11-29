import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-api';
import { logAdminAction } from '@/lib/audit';
import { createClient } from '@/lib/supabase/server';
import { adminRefundSchema, zodMessage } from '@/lib/validation';
import { issueRefund, type IssueRefundResult } from '@/src/lib/payments/refund';
import { rateLimit } from '@/src/lib/rateLimit';

function statusCodeFor(result: IssueRefundResult) {
  if (result.status === 'invalid') return 400;
  if (result.status === 'invalid_state' || result.status === 'amount_too_high') return 409;
  if (result.status === 'payment_not_found') return 404;
  if (!result.ok) return 502;
  return 200;
}

function safeMessageFor(result: IssueRefundResult) {
  switch (result.status) {
    case 'invalid':
      return 'Enter valid refund details.';
    case 'invalid_state':
      return 'This payment cannot be refunded from its current state.';
    case 'payment_not_found':
      return 'Payment not found.';
    case 'amount_too_high':
      return 'Refund exceeds the remaining amount.';
    case 'no_payment':
      return 'No online payment was found for this booking.';
    case 'already_recorded':
      return 'This refund has already been recorded.';
    case 'failed':
      return 'The refund failed. Check Razorpay before retrying.';
    case 'pending':
      return 'Refund issued; status will sync from Razorpay.';
    case 'error':
      return 'Could not complete the refund. Please try again.';
    default:
      return 'Refund processed.';
  }
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const rate = await rateLimit(`admin:refund:${auth.context.user.id}`, 20, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many refund attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const parsed = adminRefundSchema.safeParse({ ...payload, bookingId: params.id });
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const supabase = createClient();
  const { data: payment, error: paymentError } = await supabase
    .from('payments')
    .select('id, booking_id, razorpay_payment_id')
    .eq('razorpay_payment_id', parsed.data.paymentId)
    .maybeSingle();

  if (paymentError) {
    console.error('[admin] refund lookup failed', { bookingId: parsed.data.bookingId });
    return NextResponse.json({ error: 'Could not check the payment.' }, { status: 502 });
  }

  if (!payment || payment.booking_id !== parsed.data.bookingId) {
    return NextResponse.json({ error: 'Payment not found for this booking.' }, { status: 404 });
  }

  const amountKey = Math.round(parsed.data.amount * 100);
  const idempotencyKey =
    parsed.data.idempotencyKey ?? `admin_refund_${parsed.data.bookingId}_${parsed.data.paymentId}_${amountKey}`;
  const result = await issueRefund({ ...parsed.data, idempotencyKey });

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: auth.context.user.id,
      action: 'issue_refund',
      entityType: 'payment',
      entityId: payment.id,
      changes: {
        booking_id: parsed.data.bookingId,
        payment_id: parsed.data.paymentId,
        amount: parsed.data.amount,
        reason: parsed.data.reason,
        status: result.status,
        refund_id: result.refundId
      }
    });
  } catch {
    auditWarning = true;
    console.error('[admin] refund audit failed', { bookingId: parsed.data.bookingId });
  }

  const statusCode = statusCodeFor(result);
  if (statusCode >= 400) {
    return NextResponse.json(
      {
        error: safeMessageFor(result),
        status: result.status,
        auditWarning
      },
      { status: statusCode }
    );
  }

  return NextResponse.json({
    ok: true,
    refundId: result.refundId,
    status: result.status,
    message: safeMessageFor(result),
    auditWarning
  });
}
