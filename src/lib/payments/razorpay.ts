import Razorpay from 'razorpay';
import { serverEnv } from '@/lib/env';

let client: Razorpay | null = null;

function assertServerRuntime() {
  if (typeof window !== 'undefined') {
    throw new Error('Razorpay server helpers must only be used on the server');
  }
}

export async function createRazorpayRefund(input: {
  paymentId: string;
  amountPaise: number;
  notes: Record<string, string>;
  receipt: string;
  idempotencyKey: string;
}) {
  assertServerRuntime();
  const env = serverEnv();
  const authorization = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${input.paymentId}/refunds`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authorization}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Idempotency-Key': input.idempotencyKey
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        notes: input.notes,
        receipt: input.receipt
      }),
      cache: 'no-store'
    }
  );

  if (!response.ok) {
    throw new Error(`Razorpay refund failed with status ${response.status}`);
  }

  return response.json();
}

export function getRazorpay() {
  assertServerRuntime();
  if (client) return client;

  const env = serverEnv();
  client = new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET
  });

  return client;
}
