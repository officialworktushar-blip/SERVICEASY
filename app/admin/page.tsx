import { AdminDashboard, type AdminDashboardData } from '@/components/admin/admin-dashboard';
import { requireAdmin } from '@/lib/auth';
import { getAppSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

function dayKey(value: Date) {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
}

export default async function AdminDashboardPage() {
  await requireAdmin();
  const supabase = createClient();
  const settings = await getAppSettings();

  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const thirtyDaysStart = new Date(todayStart);
  thirtyDaysStart.setUTCDate(thirtyDaysStart.getUTCDate() - 29);
  const staleBefore = new Date(now.getTime() - settings.responderStaleTimeoutSeconds * 1000).toISOString();
  const longSearchBefore = new Date(
    now.getTime() - Math.max(300, settings.acceptTimeoutSeconds * 2) * 1000
  ).toISOString();

  const [
    bookingsResult,
    categoriesResult,
    paymentsResult,
    refundsResult,
    vendorsResult,
    ambulancesResult,
    locationsResult
  ] = await Promise.all([
    supabase
      .from('bookings')
      .select(
        'id, tracking_token, customer_name, customer_phone, category_id, pickup_address, status, booking_fee, estimated_fare, search_started_at, created_at'
      )
      .gte('created_at', thirtyDaysStart.toISOString())
      .order('created_at', { ascending: false }),
    supabase.from('ambulance_categories').select('id, name'),
    supabase
      .from('payments')
      .select('booking_id, amount, status, created_at')
      .gte('created_at', todayStart.toISOString()),
    supabase
      .from('refunds')
      .select('amount, status, created_at')
      .gte('created_at', todayStart.toISOString()),
    supabase
      .from('vendors')
      .select('id, business_name, approval_status, created_at'),
    supabase
      .from('ambulances')
      .select('id, vehicle_number, vendor_id, verification_status, availability, is_active, created_at, updated_at'),
    supabase.from('ambulance_locations').select('ambulance_id, updated_at')
  ]);

  const bookings = bookingsResult.data ?? [];
  const categories = categoriesResult.data ?? [];
  const payments = paymentsResult.data ?? [];
  const refunds = refundsResult.data ?? [];
  const vendors = vendorsResult.data ?? [];
  const ambulances = ambulancesResult.data ?? [];
  const locations = locationsResult.data ?? [];
  const categoryMap = new Map(categories.map((row) => [row.id, row.name]));

  const todayBookings = bookings.filter((row) => Date.parse(row.created_at) >= todayStart.getTime());
  const paidBookingIds = new Set(
    payments
      .filter((row) => ['paid', 'partially_refunded', 'refunded'].includes(row.status))
      .map((row) => row.booking_id)
  );
  const revenue = payments
    .filter((row) => ['paid', 'partially_refunded', 'refunded'].includes(row.status))
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const refunded = refunds
    .filter((row) => row.status !== 'failed')
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const bookingFees = todayBookings
    .filter((row) => paidBookingIds.has(row.id))
    .reduce((sum, row) => sum + Number(row.booking_fee || 0), 0);

  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(thirtyDaysStart);
    date.setUTCDate(date.getUTCDate() + index);
    return dayKey(date);
  });
  const dayCounts = new Map(days.map((day) => [day, 0]));
  const categoryCounts = new Map(categories.map((row) => [row.name, 0]));
  const hourCounts = Array.from({ length: 24 }, (_, hour) => ({ hour, bookings: 0 }));

  for (const booking of bookings) {
    const created = new Date(booking.created_at);
    const key = dayKey(created);
    if (dayCounts.has(key)) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    const categoryName = categoryMap.get(booking.category_id) || 'Ambulance';
    categoryCounts.set(categoryName, (categoryCounts.get(categoryName) ?? 0) + 1);
    const bucket = hourCounts[created.getUTCHours()];
    if (!bucket) continue;
    bucket.bookings += 1;
  }

  const activeAmbulanceIds = new Set(
    ambulances.filter((row) => row.is_active).map((row) => row.id)
  );
  const onlineAmbulanceIds = new Set(
    locations
      .filter(
        (row) =>
          activeAmbulanceIds.has(row.ambulance_id) &&
          Date.parse(row.updated_at) >= Date.parse(staleBefore)
      )
      .map((row) => row.ambulance_id)
  );

  const pendingVendors: AdminDashboardData['alerts'] = vendors
    .filter((row) => row.approval_status === 'pending')
    .map((row) => ({
      id: `vendor-${row.id}`,
      kind: 'pending_vendor',
      title: 'Vendor awaiting approval',
      detail: row.business_name || 'Unnamed vendor',
      href: `/admin/vendors/${row.id}`,
      createdAt: row.created_at
    }));

  const pendingAmbulances: AdminDashboardData['alerts'] = ambulances
    .filter((row) => row.verification_status === 'pending')
    .map((row) => ({
      id: `ambulance-${row.id}`,
      kind: 'pending_ambulance',
      title: 'Ambulance awaiting verification',
      detail: row.vehicle_number,
      href: '/admin/ambulances',
      createdAt: row.created_at
    }));

  const longSearches: AdminDashboardData['alerts'] = bookings.flatMap((row) => {
    if (
      row.status !== 'searching' ||
      !row.search_started_at ||
      Date.parse(row.search_started_at) >= Date.parse(longSearchBefore)
    ) {
      return [];
    }
    return [
      {
        id: `search-${row.id}`,
        kind: 'long_search',
        title: 'Search is taking too long',
        detail: `${row.customer_name} · ${row.pickup_address}`,
        href: `/admin/bookings/${row.id}`,
        createdAt: row.search_started_at
      }
    ];
  });

  const data: AdminDashboardData = {
    categories: categories.map((row) => ({ id: row.id, name: row.name })),
    today: {
      bookings: todayBookings.length,
      revenue,
      refunded,
      bookingFees,
      activeTrips: bookings.filter((row) =>
        ['accepted', 'on_the_way', 'arrived', 'picked_up'].includes(row.status)
      ).length,
      completed: todayBookings.filter((row) => row.status === 'completed').length,
      cancelled: todayBookings.filter((row) => row.status === 'cancelled').length,
      noAmbulance: todayBookings.filter((row) => row.status === 'no_ambulance_found').length,
      pendingVendors: vendors.filter((row) => row.approval_status === 'pending').length,
      approvedVendors: vendors.filter((row) => row.approval_status === 'approved').length,
      pendingAmbulances: ambulances.filter((row) => row.verification_status === 'pending').length,
      verifiedAmbulances: ambulances.filter(
        (row) => row.is_active && row.verification_status === 'approved'
      ).length,
      onlineAmbulances: onlineAmbulanceIds.size
    },
    bookingsByDay: days.map((date) => ({ date, bookings: dayCounts.get(date) ?? 0 })),
    bookingsByCategory: [...categoryCounts.entries()]
      .map(([name, bookings]) => ({ name, bookings }))
      .filter((row) => row.bookings > 0),
    hourlyDemand: hourCounts.map((row) => ({
      hour: `${String(row.hour).padStart(2, '0')}:00`,
      bookings: row.bookings
    })),
    recentBookings: bookings.slice(0, 8).map((row) => ({
      id: row.id,
      trackingToken: row.tracking_token,
      customerName: row.customer_name,
      categoryName: categoryMap.get(row.category_id) || 'Ambulance',
      status: row.status,
      estimate: row.estimated_fare,
      createdAt: row.created_at
    })),
    alerts: [...pendingVendors, ...pendingAmbulances, ...longSearches].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    ),
    generatedAt: Date.now()
  };

  return <AdminDashboard data={data} serverNow={Date.now()} />;
}
