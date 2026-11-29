import Link from 'next/link';
import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { PageHeader, StatusBadge } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { formatCurrency } from '@/lib/utils';

export const metadata = { title: 'Bookings' };
export const dynamic = 'force-dynamic';

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default async function AdminBookingsPage() {
  await requireAdmin();
  const supabase = createClient();

  const [{ data: bookingRows }, { data: categoryRows }] = await Promise.all([
    supabase
      .from('bookings')
      .select('id, tracking_token, category_id, customer_name, customer_phone, pickup_address, status, estimated_fare, refund_flagged, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('ambulance_categories').select('id, name')
  ]);

  const bookings = bookingRows ?? [];
  const categoryMap = new Map((categoryRows ?? []).map((row) => [row.id, row.name]));

  if (bookings.length === 0) {
    return (
      <AdminPlaceholder
        title="Bookings"
        description="Bookings will appear here as soon as a customer creates one."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        description="Every ambulance request, its current status and tracking link."
      />

      <Card>
        <CardHeader>
          <CardTitle>All bookings</CardTitle>
          <CardDescription>Open a booking to review its map, responder and payment.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {bookings.map((booking) => (
            <Link
              key={booking.id}
              href={`/admin/bookings/${booking.id}`}
              className="flex flex-col gap-3 rounded-lg border border-navy-100 p-4 transition hover:border-navy-200 hover:bg-surface sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{booking.customer_name}</span>
                  <StatusBadge status={booking.status} />
                  {booking.refund_flagged && <Badge variant="emergency">Refund flagged</Badge>}
                </div>
                <p className="truncate text-sm text-navy-400">{booking.pickup_address}</p>
                <p className="text-xs text-navy-400">
                  {categoryMap.get(booking.category_id) || 'Ambulance'} · {booking.customer_phone} ·{' '}
                  {formatDate(booking.created_at)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <div className="text-right">
                  <p className="text-xs text-navy-400">Estimate</p>
                  <p className="font-semibold">{formatCurrency(booking.estimated_fare)}</p>
                </div>
                <span className="text-xs font-mono text-navy-400">
                  {booking.tracking_token.slice(0, 8)}
                </span>
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
