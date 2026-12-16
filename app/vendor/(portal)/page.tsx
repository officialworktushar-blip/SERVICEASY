import Link from 'next/link';
import { startOfDay } from 'date-fns';
import {
  Ambulance,
  ArrowRight,
  BadgeIndianRupee,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Radio
} from 'lucide-react';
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

  const todayStart = startOfDay(new Date()).toISOString();
  const [todayResult, completedResult] = await Promise.all([
    admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('assigned_vendor_id', context.vendor.id)
      .gte('created_at', todayStart),
    admin
      .from('bookings')
      .select('estimated_fare')
      .eq('assigned_vendor_id', context.vendor.id)
      .eq('status', 'completed')
      .limit(1000)
  ]);

  if (todayResult.error) {
    console.error('[vendor/dashboard] failed to load today count', {
      step: 'bookings.count_today',
      userId: context.user.id,
      message: todayResult.error.message,
      code: errorFieldValue(todayResult.error, 'code')
    });
  }
  if (completedResult.error) {
    console.error('[vendor/dashboard] failed to load earnings', {
      step: 'bookings.earnings',
      userId: context.user.id,
      message: completedResult.error.message,
      code: errorFieldValue(completedResult.error, 'code')
    });
  }

  const fleet = ambulances ?? [];
  const recent = bookings ?? [];
  const totalCount = fleet.length;
  const availableCount = fleet.filter((item) => item.availability === 'available').length;
  const busyCount = fleet.filter((item) => item.availability === 'busy').length;
  const pendingCount = fleet.filter((item) => item.verification_status === 'pending').length;
  const todayBookings = todayResult.count ?? 0;
  const completedRows = completedResult.data ?? [];
  const completedCount = completedRows.length;
  const estimatedEarnings = completedRows.reduce(
    (sum, row) => sum + Number(row.estimated_fare || 0),
    0
  );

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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Fleet size</CardTitle>
            <Ambulance className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalCount}</p>
            <p className="text-xs text-navy-400">
              {pendingCount} pending verification
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Available</CardTitle>
            <Radio className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{availableCount}</p>
            <p className="text-xs text-navy-400">Ready for dispatch</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">On a trip</CardTitle>
            <Clock3 className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{busyCount}</p>
            <p className="text-xs text-navy-400">Ambulances busy right now</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Today&apos;s bookings</CardTitle>
            <CalendarCheck className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{todayBookings}</p>
            <p className="text-xs text-navy-400">Assigned to your fleet today</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Completed trips</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{completedCount}</p>
            <p className="text-xs text-navy-400">All time</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-navy-500">Est. earnings</CardTitle>
            <BadgeIndianRupee className="h-4 w-4 text-navy-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(estimatedEarnings)}</p>
            <p className="text-xs text-navy-400">From completed trips</p>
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
                    <Link href={`/vendor/trips/${booking.id}`}>Open trip</Link>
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
