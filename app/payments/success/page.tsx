import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { CheckoutRedirect } from '@/components/payments/checkout-redirect';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { trackingTokenSchema } from '@/lib/validation';

export const metadata: Metadata = { title: 'Payment received' };

export default function PaymentSuccessPage({
  searchParams
}: {
  searchParams: { token?: string | string[]; verified?: string | string[] };
}) {
  const rawToken = Array.isArray(searchParams.token) ? searchParams.token[0] : searchParams.token;
  const token = rawToken && trackingTokenSchema.safeParse(rawToken).success ? rawToken : null;
  const trackingHref = token ? `/track/${token}` : '/book/track';
  const rawVerified = Array.isArray(searchParams.verified) ? searchParams.verified[0] : searchParams.verified;

  return (
    <main className="container flex min-h-[70vh] max-w-xl items-center py-10">
      <h1 className="sr-only">Payment received</h1>
      <CheckoutRedirect href={trackingHref} seconds={5} />
      <Card className="w-full">
        <CardHeader className="items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <CardTitle>Payment received</CardTitle>
          <CardDescription>
            Razorpay will confirm the payment to our server. Ambulance dispatch starts automatically after that confirmation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {rawVerified === '0' && (
            <Alert className="text-left">
              <AlertDescription>
                We could not confirm the checkout callback here. Check your booking status; the webhook is the final confirmation.
              </AlertDescription>
            </Alert>
          )}
          <Button asChild variant="emergency" className="w-full">
            <Link href={trackingHref}>View booking status</Link>
          </Button>
          <p className="text-xs text-navy-400">You will be redirected automatically.</p>
        </CardContent>
      </Card>
    </main>
  );
}
