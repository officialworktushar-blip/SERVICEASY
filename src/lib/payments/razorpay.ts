import Razorpay from 'razorpay';
import { serverEnv } from '@/lib/env';

let client: Razorpay | null = null;

export function getRazorpay() {
  if (client) return client;

  const env = serverEnv();
  client = new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET
  });

  return client;
}
