import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/lib/supabase/types';
import {
  razorpayOrderResponseSchema,
  razorpayPaymentEntitySchema,
  razorpayRefundEntitySchema
} from '@/lib/validation';
import { mergePaymentRaw, paiseToInr } from './amount';
import { getRazorpay } from './razorpay';

type PaymentEntity = z.infer<typeof razorpayPaymentEntitySchema>;
type RefundEntity = z.infer<typeof razorpayRefundEntitySchema>;

export type WebhookResult = {
  ok: boolean;
  status:
    | 'dispatch_started'
    | 'dispatch_already_started'
    | 'already_recorded'
    | 'recorded'
    | 'unknown_order'
    | 'unknown_payment'
    | 'ignored';
  bookingId?: string;
};

const rpcResultSchema = z.object({
  status: z.string(),
  dispatch: z.string().optional(),
  booking_id: z.string().uuid().optional()
});

async function reconcileMissingOrder(orderId: string) {
  let orderData: unknown;
  try {
    orderData = await getRazorpay().orders.fetch(orderId);
  } catch {
    return;
  }

  const order = razorpayOrderResponseSchema.safeParse(orderData);
  if (!order.success) return;

  const notes = (orderData as { notes?: unknown }).notes;
  const bookingId =
    notes && typeof notes === 'object' && !Array.isArray(notes)
      ? (notes as Record<string, unknown>).booking_id
      : null;

  if (typeof bookingId !== 'string' || !z.string().uuid().safeParse(bookingId).success) return;

  const admin = createAdminClient();
  const { error } = await admin.from('payments').upsert(
    {
      booking_id: bookingId,
      razorpay_order_id: order.data.id,
      amount: paiseToInr(order.data.amount),
      currency: order.data.currency,
      status: 'created',
      raw: order.data as unknown as Json
    },
    { onConflict: 'razorpay_order_id' }
  );

  if (error) throw new Error('Could not reconcile the Razorpay order.');
}

async function recordPaymentEvent(
  entity: PaymentEntity,
  failed: boolean,
  allowReconcile = true
): Promise<WebhookResult> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('record_razorpay_payment', {
    p_order_id: entity.order_id,
    p_payment_id: entity.id,
    p_amount: paiseToInr(entity.amount),
    p_raw: entity as unknown as Json,
    p_failed: failed
  });

  if (error) throw new Error('Could not record the Razorpay payment event.');

  const result = rpcResultSchema.safeParse(data);
  if (!result.success) throw new Error('Razorpay payment event response was invalid.');
  if (result.data.status === 'amount_mismatch') throw new Error('Razorpay payment amount did not match the booking.');
  if (result.data.status === 'unknown_order') {
    if (allowReconcile) {
      await reconcileMissingOrder(entity.order_id);
      return recordPaymentEvent(entity, failed, false);
    }
    return { ok: true, status: 'unknown_order' };
  }

  const bookingId = result.data.booking_id;
  if (result.data.dispatch === 'started') {
    return { ok: true, status: 'dispatch_started', bookingId };
  }
  if (result.data.dispatch === 'already_started') {
    return { ok: true, status: 'dispatch_already_started', bookingId };
  }
  return {
    ok: true,
    status: result.data.status === 'recorded' ? 'recorded' : 'already_recorded',
    bookingId
  };
}

export function handlePaymentCaptured(entity: PaymentEntity) {
  return recordPaymentEvent(entity, false);
}

export function handlePaymentFailed(entity: PaymentEntity) {
  return recordPaymentEvent(entity, true);
}

export async function handleRefundProcessed(entity: RefundEntity): Promise<WebhookResult> {
  const admin = createAdminClient();
  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .select('id, booking_id, amount, status, raw')
    .eq('razorpay_payment_id', entity.payment_id)
    .maybeSingle();

  if (paymentError) throw new Error('Could not load the refunded payment.');
  if (!payment) return { ok: true, status: 'unknown_payment' };

  const amount = paiseToInr(entity.amount);
  const raw = mergePaymentRaw(payment.raw, {
    refundProcessed: entity as unknown as Json
  });

  const entityNotes = (entity as unknown as { notes?: unknown }).notes;
  const idempotencyKey =
    entityNotes && typeof entityNotes === 'object' && !Array.isArray(entityNotes)
      ? (entityNotes as Record<string, unknown>).idempotency_key
      : null;

  if (typeof idempotencyKey === 'string') {
    const { data: existing, error: existingError } = await admin
      .from('refunds')
      .select('id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingError) throw new Error('Could not look up the refund.');

    if (existing) {
      const { error: updateError } = await admin
        .from('refunds')
        .update({
          status: 'processed',
          razorpay_refund_id: entity.id,
          updated_at: new Date().toISOString()
        })
        .eq('id', existing.id);
      if (updateError) throw new Error('Could not record the processed refund.');
    } else {
      const { error: insertError } = await admin.from('refunds').insert({
        payment_id: payment.id,
        booking_id: payment.booking_id,
        amount,
        reason: 'Razorpay refund processed',
        status: 'processed',
        razorpay_refund_id: entity.id,
        idempotency_key: idempotencyKey
      });
      if (insertError) throw new Error('Could not record the processed refund.');
    }
  } else {
    const { error: refundError } = await admin.from('refunds').upsert(
      {
        payment_id: payment.id,
        booking_id: payment.booking_id,
        amount,
        reason: 'Razorpay refund processed',
        status: 'processed',
        razorpay_refund_id: entity.id
      },
      { onConflict: 'razorpay_refund_id' }
    );
    if (refundError) throw new Error('Could not record the processed refund.');
  }

  const { data: refunds, error: refundsError } = await admin
    .from('refunds')
    .select('amount')
    .eq('payment_id', payment.id)
    .eq('status', 'processed');

  if (refundsError) throw new Error('Could not calculate the refunded total.');

  const refundedTotal = (refunds ?? []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const paymentStatus = refundedTotal >= payment.amount ? 'refunded' : 'partially_refunded';

  const { error: paymentUpdateError } = await admin
    .from('payments')
    .update({ status: paymentStatus, raw })
    .eq('id', payment.id)
    .in('status', ['paid', 'partially_refunded', 'refunded']);

  if (paymentUpdateError) throw new Error('Could not update the refunded payment.');

  return { ok: true, status: 'recorded' };
}
