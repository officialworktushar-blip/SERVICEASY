import { createAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/types';
import {
  noAmbulanceRefundSchema,
  razorpayRefundResponseSchema,
  refundCreateSchema,
  zodMessage
} from '@/lib/validation';
import { inrToPaise, mergePaymentRaw } from './amount';
import { getRazorpay } from './razorpay';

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

async function refundedTotal(admin: AdminClient, paymentId: string) {
  const { data, error } = await admin
    .from('refunds')
    .select('amount')
    .eq('payment_id', paymentId)
    .eq('status', 'processed');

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
    alreadyRefunded = await refundedTotal(admin, payment.id);
  } catch {
    console.error('[payments] refund lookup failed', { step: 'refunds' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not check existing refunds.' };
  }

  if (payment.status === 'refunded' || alreadyRefunded >= parsed.data.amount) {
    return { ok: true, refundId: null, status: 'already_recorded' };
  }

  if (parsed.data.amount > payment.amount - alreadyRefunded) {
    return { ok: false, refundId: null, status: 'amount_too_high', message: 'Refund exceeds the remaining amount.' };
  }

  let result: unknown;
  try {
    result = await getRazorpay().payments.refund(parsed.data.paymentId, {
      amount: inrToPaise(parsed.data.amount),
      notes: { reason: parsed.data.reason },
      receipt: `refund_${payment.id.replaceAll('-', '')}`
    });
  } catch {
    console.error('[payments] refund request failed', { paymentId: parsed.data.paymentId });
    return { ok: false, refundId: null, status: 'error', message: 'Could not issue the refund. Please try again.' };
  }

  const refund = razorpayRefundResponseSchema.safeParse(result);
  if (!refund.success) {
    return { ok: false, refundId: null, status: 'error', message: 'Payment service returned an invalid refund.' };
  }

  const raw: Json = mergePaymentRaw(payment.raw, {
    lastRefund: {
      refundId: refund.data.id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      status: refund.data.status
    }
  });

  const { error: refundError } = await admin.from('refunds').upsert(
    {
      payment_id: payment.id,
      booking_id: payment.booking_id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      status: refund.data.status,
      razorpay_refund_id: refund.data.id
    },
    { onConflict: 'razorpay_refund_id' }
  );

  if (refundError) {
    console.error('[payments] refund recording failed', { step: 'database' });
    return { ok: false, refundId: refund.data.id, status: 'error', message: 'Could not record the refund.' };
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

export async function refundNoAmbulanceFound(input: unknown): Promise<IssueRefundResult> {
  const parsed = noAmbulanceRefundSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, refundId: null, status: 'invalid', message: zodMessage(parsed.error) };
  }

  const admin = createAdminClient();
  const { data: booking, error: bookingError } = await admin
    .from('bookings')
    .select('id, status, refund_flagged')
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
    return { ok: true, refundId: null, status: 'already_recorded' };
  }

  const { data: updated, error: updateError } = await admin
    .from('bookings')
    .update({ status: 'no_ambulance_found' })
    .eq('id', booking.id)
    .in('status', ['searching', 'accepted'])
    .select('id');

  if (updateError) {
    console.error('[payments] no-ambulance status update failed', { step: 'database' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not update the booking.' };
  }

  if (!updated?.length && booking.status !== 'no_ambulance_found') {
    return {
      ok: false,
      refundId: null,
      status: 'invalid_state',
      message: 'This booking cannot be refunded from its current state.'
    };
  }

  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .select('razorpay_payment_id, amount')
    .eq('booking_id', booking.id)
    .in('status', ['paid', 'partially_refunded'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (paymentError) {
    console.error('[payments] no-ambulance refund lookup failed', { step: 'payment' });
    return { ok: false, refundId: null, status: 'error', message: 'Could not check the payment.' };
  }

  let result: IssueRefundResult = { ok: true, refundId: null, status: 'no_payment' };
  if (payment?.razorpay_payment_id) {
    result = await issueRefund({
      paymentId: payment.razorpay_payment_id,
      amount: payment.amount,
      reason: parsed.data.reason
    });
  }

  if (result.ok) {
    const { error: flagError } = await admin
      .from('bookings')
      .update({ refund_flagged: true })
      .eq('id', booking.id);

    if (flagError) {
      console.error('[payments] refund flag update failed', { step: 'database' });
    }
  }

  return result;
}
