import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AdminPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-navy-500">{description}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Operations guidance</CardTitle>
          <CardDescription>
            Live booking, payment and responder details are available in the dashboard and the dedicated sections in
            the sidebar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-relaxed text-navy-600">
          <p>
            Use Bookings to review active trips, Payments to verify Razorpay transactions and issue refunds, and
            Audit Log to trace every administrative change. Assignments and cancellations should always be made from
            the booking detail page so the audit trail stays complete.
          </p>
          <Button asChild variant="outline">
            <Link href="/admin">Back to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
