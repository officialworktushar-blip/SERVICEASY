import Link from 'next/link';
import { Ambulance, ArrowRight, ClipboardList, Clock3, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/state';
import { requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils';
import { vendorPaths } from '@/lib/vendor-access';

export const metadata = { title: 'Partner dashboard' };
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

export default async function VendorDashboardPage() {
  const context = await requireVendor();
  const admin = createAdminClient();

  const { data: ambulances, error: ambulanceError } = await admin
    .from('ambulances')
    .select('id, availability, verification_status, is_active')
    .eq('vendor_id', context.vendor.id);

  if (ambulanceError) {
    console.error('[vendor/dashboard] failed to load fleet', {
      step: 'ambulances.select',
      userId: context.user.id,
      message: ambulanceError.message,
      code: errorFieldValue(ambulanceError, 'code')
    });
  }

  const { data: bookings, error: bookingError } = await admin
    .from('bookings')
    .select(
      'id, tracking_token, customer_name, pickup_address, status, estimated_fare, created_at, assigned_ambulance_id'
    )
    .eq('assigned_vendor_id', context.vendor.id)
    .order('created_at', { ascending: false })
    .limit(8);

  if (bookingError) {
    console.error('[vendor/dashboard] failed to load bookings', {
      step: 'bookings.select',
      userId: context.user.id,
      message: bookingError.message,
      code: errorFieldValue(bookingError, 'code')
    });
  }

  const fleet = ambulances ?? [];
  const recent = bookings ?? [];
  const onlineCount = fleet.filter((item) => item.availability === 'available').length;
  const pendingCount = fleet.filter((item) => item.verification_status === 'pending').length;
  const completedCount = recent.filter((item) => item.status === 'completed').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Welcome, ${context.vendor.business_name}`}
        description="Your fleet status and latest bookings at a glance."
        action={
          <Button asChild variant="emergency" size="sm">
            <Link href={vendorPaths.ambulances}>
              Manage fleet <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Fleet size</CardTitle>
            <Ambulance className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{fleet.length}</p>
            <p className="text-xs text-navy-400">Registered ambulances</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Online now</CardTitle>
            <Clock3 className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{onlineCount}</p>
            <p className="text-xs text-navy-400">Available for dispatch</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Pending verification</CardTitle>
            <ShieldCheck className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{pendingCount}</p>
            <p className="text-xs text-navy-400">Awaiting admin review</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Recent completed</CardTitle>
            <ClipboardList className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{completedCount}</p>
            <p className="text-xs text-navy-400">From latest 8 bookings</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Latest bookings</CardTitle>
            <CardDescription>Trips assigned to your vendor account.</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href={vendorPaths.bookings}>View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {recent.length === 0 ? (
            <p className="rounded-md border border-dashed border-navy-100 p-6 text-center text-sm text-navy-400">
              No bookings assigned yet.
            </p>
          ) : (
            recent.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-col gap-2 rounded-md border border-navy-100 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold">{booking.customer_name}</p>
                  <p className="text-xs text-navy-400">
                    {booking.pickup_address} · {formatDateTime(booking.created_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(booking.status)}>{titleCase(booking.status)}</Badge>
                  <span className="text-sm font-semibold">{formatCurrency(booking.estimated_fare)}</span>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/track/${booking.tracking_token}`}>Track</Link>
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
