import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/state';
import { requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils';

export const metadata = { title: 'Bookings' };
export const dynamic = 'force-dynamic';

type StatusBadgeVariant = 'success' | 'emergency' | 'warning' | 'secondary';

function statusVariant(status: string): StatusBadgeVariant {
  if (status === 'completed') return 'success';
  if (status === 'cancelled' || status === 'no_ambulance_found') return 'emergency';
  if (status === 'accepted' || status === 'on_the_way' || status === 'arrived' || status === 'picked_up') {
    return 'warning';
  }
  return 'secondary';
}

export default async function VendorBookingsPage() {
  const context = await requireVendor();
  const admin = createAdminClient();

  const { data: bookings, error } = await admin
    .from('bookings')
    .select(
      'id, tracking_token, customer_name, customer_phone, pickup_address, destination_text, status, estimated_fare, assigned_ambulance_id, created_at, completed_at'
    )
    .eq('assigned_vendor_id', context.vendor.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('[vendor/bookings] failed to load bookings', {
      step: 'bookings.select',
      userId: context.user.id,
      vendorId: context.vendor.id,
      message: error.message,
      code: errorFieldValue(error, 'code'),
      details: errorFieldValue(error, 'details')
    });
  }

  const rows = bookings ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        description="All trips assigned to your vendor account, newest first."
      />

      <Card>
        <CardHeader>
          <CardTitle>Booking history</CardTitle>
          <CardDescription>Showing up to 100 recent bookings.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-navy-100 p-10 text-center">
              <ClipboardList className="h-6 w-6 text-navy-400" />
              <p className="text-sm font-medium">No bookings yet</p>
              <p className="text-xs text-navy-400">Bookings assigned to your fleet will appear here.</p>
            </div>
          ) : (
            rows.map((booking) => (
              <div key={booking.id} className="rounded-md border border-navy-100 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{booking.customer_name}</p>
                    <p className="text-xs text-navy-400">{booking.customer_phone}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(booking.status)}>{titleCase(booking.status)}</Badge>
                    <span className="text-sm font-semibold">{formatCurrency(booking.estimated_fare)}</span>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/track/${booking.tracking_token}`}>Track</Link>
                    </Button>
                  </div>
                </div>
                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <p>
                    <span className="text-navy-400">Pickup:</span> {booking.pickup_address}
                  </p>
                  <p>
                    <span className="text-navy-400">Destination:</span>{' '}
                    {booking.destination_text || 'Not provided'}
                  </p>
                  <p>
                    <span className="text-navy-400">Created:</span> {formatDateTime(booking.created_at)}
                  </p>
                  <p>
                    <span className="text-navy-400">Completed:</span> {formatDateTime(booking.completed_at)}
                  </p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
