import type { Metadata } from 'next';
import Link from 'next/link';
import { XCircle } from 'lucide-react';
import { CheckoutRedirect } from '@/components/payments/checkout-redirect';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { trackingTokenSchema } from '@/lib/validation';

export const metadata: Metadata = { title: 'Payment not completed' };

export default function PaymentFailurePage({
  searchParams
}: {
  searchParams: { token?: string | string[] };
}) {
  const rawToken = Array.isArray(searchParams.token) ? searchParams.token[0] : searchParams.token;
  const token = rawToken && trackingTokenSchema.safeParse(rawToken).success ? rawToken : null;
  const trackingHref = token ? `/track/${token}` : '/book/track';

  return (
    <main className="container flex min-h-[70vh] max-w-xl items-center py-10">
      <h1 className="sr-only">Payment not completed</h1>
      <CheckoutRedirect href={trackingHref} seconds={8} />
      <Card className="w-full">
        <CardHeader className="items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-emergency-50 text-emergency">
            <XCircle className="h-7 w-7" />
          </span>
          <CardTitle>Payment not completed</CardTitle>
          <CardDescription>
            Your booking is still reserved. You can try the booking fee payment again without creating another booking.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-center">
          <Button asChild variant="emergency" className="w-full">
            <Link href={token ? `/book?resume=${encodeURIComponent(token)}` : '/book'}>Retry payment</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href={trackingHref}>View booking status</Link>
          </Button>
          <p className="text-xs text-navy-400">You will be redirected to tracking automatically.</p>
        </CardContent>
      </Card>
    </main>
  );
}
