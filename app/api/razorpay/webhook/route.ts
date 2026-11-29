import { NextResponse } from 'next/server';
import { razorpayWebhookSchema, zodMessage } from '@/lib/validation';
import { runDispatchForBooking } from '@/src/lib/dispatch';
import { verifyHmacSha256 } from '@/src/lib/payments/signature';
import {
  handlePaymentCaptured,
  handlePaymentFailed,
  handleRefundProcessed,
  type WebhookResult
} from '@/src/lib/payments/webhook';

export async function POST(request: Request) {
  const signature = request.headers.get('x-razorpay-signature');
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret) {
    console.error('[razorpay-webhook] configuration missing');
    return NextResponse.json({ error: 'Webhook is not configured.' }, { status: 500 });
  }

  if (!signature) {
    return NextResponse.json({ error: 'Missing webhook signature.' }, { status: 401 });
  }

  const rawBody = await request.text();
  if (!verifyHmacSha256(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
  }

  const parsed = razorpayWebhookSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const { event, payload: webhookPayload } = parsed.data;
  let result: WebhookResult = { ok: true, status: 'ignored' };

  try {
    if (event === 'payment.captured' && webhookPayload.payment) {
      result = await handlePaymentCaptured(webhookPayload.payment.entity);
      if (result.bookingId) {
        try {
          await runDispatchForBooking(result.bookingId);
        } catch {
          console.error('[razorpay-webhook] immediate dispatch failed', {
            bookingId: result.bookingId
          });
        }
      }
    } else if (event === 'payment.failed' && webhookPayload.payment) {
      result = await handlePaymentFailed(webhookPayload.payment.entity);
    } else if (event === 'refund.processed' && webhookPayload.refund) {
      result = await handleRefundProcessed(webhookPayload.refund.entity);
    }
  } catch {
    console.error('[razorpay-webhook] processing failed', { event });
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 });
  }

  return NextResponse.json({ received: true, event, result: result.status });
}
