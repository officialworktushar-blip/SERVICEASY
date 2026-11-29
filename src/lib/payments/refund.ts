import { randomUUID } from 'crypto';
import { logAdminAction } from '@/lib/audit';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/types';
import {
  noAmbulanceRefundSchema,
  razorpayRefundResponseSchema,
  refundCreateSchema,
  zodMessage
} from '@/lib/validation';
import { inrToPaise, mergePaymentRaw } from './amount';
import { createRazorpayRefund } from './razorpay';

export type IssueRefundResult = {
  ok: boolean;
  refundId: string | null;
  status:
    | 'processed'
    | 'pending'
    | 'failed'
    | 'already_recorded'
    | 'no_payment'
    | 'invalid'
    | 'invalid_state'
    | 'payment_not_found'
    | 'amount_too_high'
    | 'error';
  message?: string;
};

type AdminClient = ReturnType<typeof createAdminClient>;

async function refundedTotal(admin: AdminClient, paymentId: string, statuses: string[] = ['processed']) {
  const { data, error } = await admin
    .from('refunds')
    .select('amount')
    .eq('payment_id', paymentId)
    .in('status', statuses);

  if (error) throw new Error('Could not load existing refunds.');
  return (data ?? []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
}

async function syncPaymentRefundStatus(
  admin: AdminClient,
  paymentId: string,
  originalAmount: number,
  raw: Json
) {
  const total = await refundedTotal(admin, paymentId);
  const status = total >= originalAmount ? 'refunded' : total > 0 ? 'partially_refunded' : 'paid';
  const { error } = await admin.from('payments').update({ status, raw }).eq('id', paymentId);
  if (error) throw new Error('Could not update the refunded payment.');
}

export async function issueRefund(input: unknown): Promise<IssueRefundResult> {
  const parsed = refundCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, refundId: null, status: 'invalid', message: zodMessage(parsed.error) };
  }

  const admin = createAdminClient();
  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .select('id, booking_id, amount, status, raw')
    .eq('razorpay_payment_id', parsed.data.paymentId)
    .maybeSingle();

  if (paymentError) {
    console.error('[payments] refund lookup failed', { step: 'payment' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not check the payment.' };
  }

  if (!payment) {
    return { ok: false, refundId: null, status: 'payment_not_found', message: 'Payment not found.' };
  }

  if (!['paid', 'partially_refunded', 'refunded'].includes(payment.status)) {
    return { ok: false, refundId: null, status: 'invalid_state', message: 'This payment cannot be refunded.' };
  }

  let alreadyRefunded: number;
  try {
    alreadyRefunded = await refundedTotal(admin, payment.id, ['processed', 'pending']);
  } catch {
    console.error('[payments] refund lookup failed', { step: 'refunds' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not check existing refunds.' };
  }

  if (payment.status === 'refunded' || payment.amount - alreadyRefunded <= 0) {
    return { ok: true, refundId: null, status: 'already_recorded' };
  }

  if (parsed.data.amount > payment.amount - alreadyRefunded) {
    return { ok: false, refundId: null, status: 'amount_too_high', message: 'Refund exceeds the remaining amount.' };
  }

  const idempotencyKey = parsed.data.idempotencyKey ?? randomUUID();
  const { data: claimedRows, error: claimError } = await admin.rpc('admin_claim_refund', {
    p_payment_id: payment.id,
    p_amount: parsed.data.amount,
    p_reason: parsed.data.reason,
    p_idempotency_key: idempotencyKey
  });

  if (claimError) {
    const message = claimError.message || '';
    if (message.includes('idempotency_key_conflict')) {
      return {
        ok: false,
        refundId: null,
        status: 'invalid_state',
        message: 'This refund request ID was used for a different refund.'
      };
    }
    if (message.includes('refund_exceeds_remaining')) {
      return { ok: false, refundId: null, status: 'amount_too_high', message: 'Refund exceeds the remaining amount.' };
    }
    if (message.includes('payment_invalid_state')) {
      return { ok: false, refundId: null, status: 'invalid_state', message: 'This payment cannot be refunded.' };
    }
    if (message.includes('payment_not_found')) {
      return { ok: false, refundId: null, status: 'payment_not_found', message: 'Payment not found.' };
    }
    console.error('[payments] refund claim failed', { step: 'claim' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not record the refund.' };
  }

  const claimed = claimedRows?.[0];
  if (!claimed) {
    console.error('[payments] refund claim failed', { step: 'empty' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not record the refund.' };
  }

  const claimedStatus =
    claimed.status === 'processed' || claimed.status === 'failed' || claimed.status === 'pending'
      ? claimed.status
      : 'pending';

  if (claimedStatus !== 'pending') {
    return {
      ok: claimedStatus !== 'failed',
      refundId: claimed.razorpay_refund_id,
      status: claimedStatus,
      message: claimedStatus === 'failed' ? 'Refund failed.' : undefined
    };
  }

  let result: unknown;
  try {
    result = await createRazorpayRefund({
      paymentId: parsed.data.paymentId,
      amountPaise: inrToPaise(parsed.data.amount),
      notes: { reason: parsed.data.reason, idempotency_key: idempotencyKey },
      receipt: `refund_${payment.id.replaceAll('-', '')}`,
      idempotencyKey
    });
  } catch {
    console.error('[payments] refund request failed', { paymentId: parsed.data.paymentId });
    return {
      ok: false,
      refundId: null,
      status: 'error',
      message: 'Refund is pending. Retry with the same request or check Razorpay before trying again.'
    };
  }

  const refund = razorpayRefundResponseSchema.safeParse(result);
  if (!refund.success) {
    return {
      ok: false,
      refundId: null,
      status: 'error',
      message: 'Refund is pending. Retry with the same request or check Razorpay before trying again.'
    };
  }

  const raw: Json = mergePaymentRaw(payment.raw, {
    lastRefund: {
      refundId: refund.data.id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      status: refund.data.status
    }
  });

  const { error: refundError } = await admin
    .from('refunds')
    .update({
      status: refund.data.status,
      razorpay_refund_id: refund.data.id,
      updated_at: new Date().toISOString()
    })
    .eq('id', claimed.id);

  if (refundError) {
    console.error('[payments] refund recording failed', { step: 'database' });
    return {
      ok: refund.data.status !== 'failed',
      refundId: refund.data.id,
      status: 'pending',
      message: 'Refund issued; status will sync from the webhook.'
    };
  }

  if (refund.data.status === 'processed') {
    try {
      await syncPaymentRefundStatus(admin, payment.id, payment.amount, raw);
    } catch {
      console.error('[payments] refund status sync failed', { step: 'database' });
      return { ok: true, refundId: refund.data.id, status: 'processed', message: 'Refund issued; status will sync from the webhook.' };
    }
  }

  return {
    ok: refund.data.status !== 'failed',
    refundId: refund.data.id,
    status: refund.data.status,
    message: refund.data.status === 'failed' ? 'Refund failed.' : undefined
  };
}

export async function refundNoAmbulanceFound(
  input: unknown,
  context: { actor?: 'admin' | 'cron'; adminId?: string | null } = {}
): Promise<IssueRefundResult> {
  const result = await processNoAmbulanceRefund(input);

  const rawBookingId =
    typeof input === 'object' && input !== null && 'bookingId' in input
      ? (input as { bookingId?: unknown }).bookingId
      : null;
  const rawReason =
    typeof input === 'object' && input !== null && 'reason' in input
      ? (input as { reason?: unknown }).reason
      : null;
  const actor = context.actor ?? 'cron';

  try {
    await logAdminAction({
      adminId: context.adminId ?? null,
      client: createAdminClient(),
      skipSessionLookup: true,
      action: actor === 'admin' ? 'no_ambulance_refund' : 'no_ambulance_refund_cron',
      entityType: 'booking',
      entityId: typeof rawBookingId === 'string' ? rawBookingId : null,
      changes: {
        actor,
        reason: typeof rawReason === 'string' ? rawReason : null,
        status: result.status,
        refund_id: result.refundId
      }
    });
  } catch {
    console.error('[payments] no-ambulance audit failed', {
      bookingId: typeof rawBookingId === 'string' ? rawBookingId : undefined
    });
  }

  return result;
}

async function processNoAmbulanceRefund(input: unknown): Promise<IssueRefundResult> {
  const parsed = noAmbulanceRefundSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, refundId: null, status: 'invalid', message: zodMessage(parsed.error) };
  }

  const admin = createAdminClient();
  const { data: booking, error: bookingError } = await admin
    .from('bookings')
    .select('id, status, refund_flagged, assigned_responder_id')
    .eq('id', parsed.data.bookingId)
    .maybeSingle();

  if (bookingError) {
    console.error('[payments] no-ambulance refund lookup failed', { step: 'booking' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not check the booking.' };
  }

  if (!booking) {
    return { ok: false, refundId: null, status: 'invalid', message: 'Booking not found.' };
  }

  if (booking.status === 'no_ambulance_found' && booking.refund_flagged) {
    const { data: refund, error: refundLookupError } = await admin
      .from('refunds')
      .select('id')
      .eq('booking_id', booking.id)
      .limit(1)
      .maybeSingle();
    if (refundLookupError) {
      console.error('[payments] no-ambulance refund lookup failed', { step: 'existing' });
      return { ok: false, refundId: null, status: 'error', message: 'Could not check existing refunds.' };
    }
    if (refund) {
      return { ok: true, refundId: null, status: 'already_recorded' };
    }
  }

  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .select('id, razorpay_payment_id, amount')
    .eq('booking_id', booking.id)
    .in('status', ['paid', 'partially_refunded'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (paymentError) {
    console.error('[payments] no-ambulance refund lookup failed', { step: 'payment' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not check the payment.' };
  }

  let remaining = 0;
  if (payment?.razorpay_payment_id) {
    let alreadyRefunded: number;
    try {
      alreadyRefunded = await refundedTotal(admin, payment.id, ['processed', 'pending']);
    } catch {
      console.error('[payments] no-ambulance refund lookup failed', { step: 'refunds' });
      return { ok: false, refundId: null, status: 'error', message: 'Could not check existing refunds.' };
    }

    remaining = Math.max(0, payment.amount - alreadyRefunded);
    if (remaining === 0) {
      return { ok: true, refundId: null, status: 'already_recorded' };
    }

    const refundValidation = refundCreateSchema.safeParse({
      paymentId: payment.razorpay_payment_id,
      amount: remaining,
      reason: parsed.data.reason
    });
    if (!refundValidation.success) {
      return { ok: false, refundId: null, status: 'invalid', message: zodMessage(refundValidation.error) };
    }
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from('bookings')
    .update({
      status: 'no_ambulance_found',
      cancelled_at: now,
      cancellation_reason: parsed.data.reason
    })
    .eq('id', booking.id)
    .in('status', ['searching', 'accepted', 'no_ambulance_found'])
    .select('id');

  if (updateError) {
    console.error('[payments] no-ambulance status update failed', { step: 'database' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not update the booking.' };
  }

  if (!updated?.length) {
    return {
      ok: false,
      refundId: null,
      status: 'invalid_state',
      message: 'This booking cannot be refunded from its current state.'
    };
  }

  if (booking.assigned_responder_id) {
    const { error: responderError } = await admin
      .from('responders')
      .update({ status: 'available', updated_at: now })
      .eq('id', booking.assigned_responder_id);
    if (responderError) {
      console.error('[payments] no-ambulance responder release failed', { step: 'database' });
    }
  }

  const { error: requestError } = await admin
    .from('booking_requests')
    .update({ status: 'cancelled', responded_at: now })
    .eq('booking_id', booking.id)
    .eq('status', 'sent');
  if (requestError) {
    console.error('[payments] no-ambulance request cleanup failed', { step: 'database' });
  }

  let result: IssueRefundResult = { ok: true, refundId: null, status: 'no_payment' };
  if (payment?.razorpay_payment_id && remaining > 0) {
    result = await issueRefund({
      paymentId: payment.razorpay_payment_id,
      amount: remaining,
      reason: parsed.data.reason,
      idempotencyKey: `no_ambulance_${booking.id}`
    });
  }

  if (result.ok) {
    const { error: flagError } = await admin
      .from('bookings')
      .update({ refund_flagged: true })
      .eq('id', booking.id);
    if (flagError) {
      console.error('[payments] no-ambulance refund flag failed', { bookingId: booking.id });
    }
  }

  return result;
}
