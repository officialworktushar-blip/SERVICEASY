'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { CreditCard, Loader2, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';

type RazorpayCheckout = new (options: Record<string, unknown>) => { open: () => void };
type VerifyOutcome = 'verified' | 'invalid' | 'unavailable';

declare global {
  interface Window {
    Razorpay?: RazorpayCheckout;
  }
}

const createOrderResponseSchema = z.object({
  orderId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  amountInr: z.number().nonnegative(),
  currency: z.string().min(3),
  keyId: z.string().min(1),
  reused: z.boolean().optional()
});

const checkoutResponseSchema = z.object({
  razorpay_payment_id: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_signature: z.string().min(1)
});

const paymentErrorSchema = z.object({ error: z.string().optional() });

const scriptId = 'razorpay-checkout-script';

function getCheckoutConstructor(): RazorpayCheckout | null {
  if (typeof window === 'undefined') return null;
  return typeof window.Razorpay === 'function' ? window.Razorpay : null;
}

function loadCheckoutScript(): Promise<boolean> {
  if (getCheckoutConstructor()) return Promise.resolve(true);

  document.getElementById(scriptId)?.remove();

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(Boolean(getCheckoutConstructor()));
    script.onerror = () => {
      script.remove();
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export function PaymentStep({
  trackingToken,
  amountInr,
  keyId,
  customerName,
  customerPhone
}: {
  trackingToken: string;
  amountInr: number;
  keyId: string;
  customerName: string;
  customerPhone: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const settledRef = useRef(false);
  const mountedRef = useRef(true);
  const amountValid = Number.isFinite(amountInr) && amountInr > 0;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function createOrder() {
    const response = await fetch('/api/payments/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackingToken })
    });
    const payload: unknown = await response.json();
    const result = paymentErrorSchema.safeParse(payload);
    if (!response.ok) {
      throw new Error(result.success ? result.data.error || 'Could not start the payment.' : 'Could not start the payment.');
    }

    const parsed = createOrderResponseSchema.safeParse(payload);
    if (!parsed.success) throw new Error('Payment service returned an invalid order.');
    return parsed.data;
  }

  async function verifyPayment(orderId: string, paymentId: string, signature: string): Promise<VerifyOutcome> {
    try {
      const response = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackingToken,
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature
        })
      });
      if (response.ok) return 'verified';
      if (response.status === 400) return 'invalid';
      return 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  async function startPayment() {
    if (!amountValid) {
      setError('The booking fee is unavailable. Reopen this page from your tracking link and try again.');
      return;
    }

    settledRef.current = false;
    setLoading(true);
    setError(null);

    try {
      const order = await createOrder();
      if (!mountedRef.current) return;
      const loaded = await loadCheckoutScript();
      if (!mountedRef.current) return;
      const Checkout = getCheckoutConstructor();
      if (!loaded || !Checkout) throw new Error('Payment checkout could not be loaded. Please try again.');

      const checkoutKey = keyId || order.keyId;
      const failureHref = `/payments/failure?token=${encodeURIComponent(trackingToken)}`;

      new Checkout({
        key: checkoutKey,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'SERVICEASY',
        description: `Ambulance booking ${trackingToken.slice(0, 8)}`,
        order_id: order.orderId,
        prefill: {
          name: customerName,
          contact: customerPhone.replace(/[\s()-]/g, '')
        },
        notes: { tracking_token: trackingToken },
        theme: { color: '#dc2626' },
        modal: {
          escape: true,
          backdropclose: false,
          ondismiss: () => {
            if (settledRef.current || !mountedRef.current) return;
            settledRef.current = true;
            router.push(failureHref);
          }
        },
        handler: async (response: unknown) => {
          if (settledRef.current || !mountedRef.current) return;
          settledRef.current = true;

          const checkout = checkoutResponseSchema.safeParse(response);
          if (!checkout.success) {
            router.push(failureHref);
            return;
          }

          const outcome = await verifyPayment(
            checkout.data.razorpay_order_id,
            checkout.data.razorpay_payment_id,
            checkout.data.razorpay_signature
          );
          if (!mountedRef.current) return;

          if (outcome === 'invalid') {
            router.push(failureHref);
            return;
          }

          router.push(
            `/payments/success?token=${encodeURIComponent(trackingToken)}&verified=${outcome === 'verified' ? '1' : '0'}`
          );
        }
      }).open();
    } catch (caught) {
      if (!mountedRef.current) return;
      settledRef.current = true;
      setLoading(false);
      setError(caught instanceof Error ? caught.message : 'Payment could not be started. Please try again.');
    }
  }

  return (
    <Card>
      <CardHeader className="items-center text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          <ShieldCheck className="h-7 w-7" />
        </span>
        <CardTitle>Pay the booking fee</CardTitle>
        <CardDescription>
          Your ambulance search starts automatically after Razorpay confirms the payment.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-center">
        <div className="rounded-lg bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Amount due now</p>
          <p className="text-2xl font-bold text-emergency">{formatCurrency(amountInr)}</p>
        </div>

        {error && (
          <Alert variant="emergency" className="text-left">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          variant="emergency"
          size="lg"
          className="w-full"
          onClick={startPayment}
          disabled={loading || !amountValid}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
          {loading
            ? 'Opening checkout…'
            : !amountValid
              ? 'Booking fee unavailable'
              : error
                ? 'Try payment again'
                : `Pay ${formatCurrency(amountInr)}`}
        </Button>

        <p className="text-xs text-navy-400">
          Secure checkout by Razorpay. Never share your card, UPI PIN or OTP with anyone.
        </p>

        <Button asChild variant="ghost" className="w-full">
          <Link href={`/track/${trackingToken}`}>View booking status</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
