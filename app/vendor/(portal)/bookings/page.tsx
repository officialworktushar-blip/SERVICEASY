import { PageHeader } from '@/components/shared/state';
import {
  VendorBookings,
  type VendorBookingRow,
  type VendorRequestRow
} from '@/components/vendor/vendor-bookings';
import { requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';

export const metadata = { title: 'Bookings' };
export const dynamic = 'force-dynamic';

const BOOKING_SELECT =
  'id, tracking_token, customer_name, customer_phone, pickup_address, destination_text, status, estimated_fare, assigned_ambulance_id, created_at, completed_at';

export default async function VendorBookingsPage() {
  const context = await requireVendor();
  const admin = createAdminClient();

  const [bookingsResult, requestsResult] = await Promise.all([
    admin
      .from('bookings')
      .select(BOOKING_SELECT)
      .eq('assigned_vendor_id', context.vendor.id)
      .order('created_at', { ascending: false })
      .limit(200),
    admin
      .from('booking_requests')
      .select('id, booking_id, status, sent_at, expires_at, distance_km, suggested_ambulance_id')
      .eq('vendor_id', context.vendor.id)
      .order('sent_at', { ascending: false })
      .limit(50)
  ]);

  if (bookingsResult.error) {
    console.error('[vendor/bookings] failed to load bookings', {
      step: 'bookings.select',
      userId: context.user.id,
      vendorId: context.vendor.id,
      message: bookingsResult.error.message,
      code: errorFieldValue(bookingsResult.error, 'code'),
      details: errorFieldValue(bookingsResult.error, 'details')
    });
  }

  if (requestsResult.error) {
    console.error('[vendor/bookings] failed to load trip requests', {
      step: 'booking_requests.select',
      userId: context.user.id,
      vendorId: context.vendor.id,
      message: requestsResult.error.message,
      code: errorFieldValue(requestsResult.error, 'code'),
      details: errorFieldValue(requestsResult.error, 'details')
    });
  }

  const requestRows = requestsResult.data ?? [];
  const requestBookingIds = [...new Set(requestRows.map((row) => row.booking_id))];

  const requestBookingsResult =
    requestBookingIds.length === 0
      ? { data: [], error: null }
      : await admin
          .from('bookings')
          .select(BOOKING_SELECT)
          .in('id', requestBookingIds);

  if (requestBookingsResult.error) {
    console.error('[vendor/bookings] failed to load request bookings', {
      step: 'bookings.select.requests',
      userId: context.user.id,
      vendorId: context.vendor.id,
      message: requestBookingsResult.error.message,
      code: errorFieldValue(requestBookingsResult.error, 'code')
    });
  }

  const toBookingRow = (booking: {
    id: string;
    customer_name: string;
    customer_phone: string | null;
    pickup_address: string;
    destination_text: string | null;
    status: string;
    estimated_fare: number | null;
    assigned_ambulance_id: string | null;
    created_at: string;
    completed_at: string | null;
  }): VendorBookingRow => ({
    id: booking.id,
    customerName: booking.customer_name,
    customerPhone: booking.customer_phone,
    pickupAddress: booking.pickup_address,
    destinationText: booking.destination_text,
    status: booking.status,
    estimatedFare: Number(booking.estimated_fare || 0),
    createdAt: booking.created_at,
    completedAt: booking.completed_at,
    ambulanceId: booking.assigned_ambulance_id
  });

  const bookings = (bookingsResult.data ?? []).map(toBookingRow);
  const requestBookings = new Map(
    (requestBookingsResult.data ?? []).map((booking) => [booking.id, toBookingRow(booking)])
  );

  const requests: VendorRequestRow[] = requestRows.map((request) => ({
    id: request.id,
    status: request.status,
    sentAt: request.sent_at,
    expiresAt: request.expires_at,
    distanceKm: Number(request.distance_km || 0),
    suggestedAmbulanceId: request.suggested_ambulance_id,
    booking: requestBookings.get(request.booking_id) ?? null
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        description="Trip offers sent to your vendor account and trips assigned to your fleet."
      />
      <VendorBookings bookings={bookings} requests={requests} />
    </div>
  );
}
