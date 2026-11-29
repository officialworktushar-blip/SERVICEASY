import { BookingsManager, type AdminBookingRow } from '@/components/admin/bookings-manager';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Bookings' };
export const dynamic = 'force-dynamic';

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

  const categoryMap = new Map((categoryRows ?? []).map((row) => [row.id, row.name]));
  const bookings: AdminBookingRow[] = (bookingRows ?? []).map((booking) => ({
    id: booking.id,
    trackingToken: booking.tracking_token,
    customerName: booking.customer_name,
    customerPhone: booking.customer_phone,
    pickupAddress: booking.pickup_address,
    categoryName: categoryMap.get(booking.category_id) || 'Ambulance',
    status: booking.status,
    estimate: Number(booking.estimated_fare || 0),
    createdAt: booking.created_at,
    refundFlagged: booking.refund_flagged
  }));
  const categories = (categoryRows ?? []).map((row) => ({ id: row.id, name: row.name }));

  return <BookingsManager bookings={bookings} categories={categories} />;
}
