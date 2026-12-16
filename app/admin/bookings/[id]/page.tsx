import { notFound } from 'next/navigation';
import { z } from 'zod';
import { AdminBookingDetail, type BookingDetailData } from '@/components/admin/booking-detail';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Booking detail' };
export const dynamic = 'force-dynamic';

export default async function AdminBookingDetailPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  if (!z.string().uuid().safeParse(params.id).success) notFound();

  const supabase = createClient();
  const { data: booking } = await supabase.from('bookings').select('*').eq('id', params.id).maybeSingle();
  if (!booking) notFound();

  const [
    { data: category },
    { data: hospital },
    { data: payment },
    { data: refunds },
    { data: requests }
  ] = await Promise.all([
    supabase.from('ambulance_categories').select('name').eq('id', booking.category_id).maybeSingle(),
    booking.hospital_id
      ? supabase.from('hospitals').select('name').eq('id', booking.hospital_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('payments')
      .select('id, status, amount, razorpay_payment_id, created_at')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('refunds')
      .select('id, amount, status, reason, created_at')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('booking_requests')
      .select('id, vendor_id, suggested_ambulance_id, ambulance_id, status, distance_km, sent_at, responded_at')
      .eq('booking_id', booking.id)
      .order('sent_at', { ascending: false })
  ]);

  const requestRows = requests ?? [];

  // Ambulances an admin can manually assign: verified, active, available,
  // matching the booking category, and owned by an approved vendor.
  const assignableStatuses = new Set(['searching', 'accepted', 'on_the_way', 'arrived']);
  const canAssign =
    assignableStatuses.has(booking.status) &&
    !(booking.status === 'searching' && booking.assigned_vendor_id !== null);

  const { data: candidateRows } = canAssign
    ? await supabase
        .from('ambulances')
        .select('id, vehicle_number, vendor_id')
        .eq('category_id', booking.category_id)
        .eq('verification_status', 'approved')
        .eq('is_active', true)
        .eq('availability', 'available')
        .not('vendor_id', 'is', null)
        .order('vehicle_number', { ascending: true })
    : { data: [] };

  const candidateVendorIds = [
    ...new Set(
      (candidateRows ?? [])
        .map((row) => row.vendor_id)
        .filter((id): id is string => id !== null)
    )
  ];
  const { data: candidateVendors } = candidateVendorIds.length
    ? await supabase
        .from('vendors')
        .select('id, business_name')
        .in('id', candidateVendorIds)
        .eq('approval_status', 'approved')
    : { data: [] };
  const assignable = canAssign
    ? (candidateVendors ?? []).map((vendor) => ({
        vendorId: vendor.id,
        vendorName: vendor.business_name || 'Vendor',
        ambulances: (candidateRows ?? [])
          .filter((row) => row.vendor_id === vendor.id)
          .map((row) => ({ id: row.id, vehicleNumber: row.vehicle_number }))
      }))
    : [];

  const vendorIds = [
    ...new Set(requestRows.map((row) => row.vendor_id).filter((id): id is string => Boolean(id)))
  ];
  const ambulanceIds = [
    ...new Set(
      [
        booking.assigned_ambulance_id,
        ...requestRows.map((row) => row.suggested_ambulance_id),
        ...requestRows.map((row) => row.ambulance_id)
      ].filter((id): id is string => Boolean(id))
    )
  ];

  const [{ data: vendors }, { data: requestAmbulances }] = await Promise.all([
    vendorIds.length
      ? supabase.from('vendors').select('id, business_name').in('id', vendorIds)
      : Promise.resolve({ data: [] }),
    ambulanceIds.length
      ? supabase
          .from('ambulances')
          .select('id, vehicle_number, model, vendor_id')
          .in('id', ambulanceIds)
      : Promise.resolve({ data: [] })
  ]);

  const vendorMap = new Map((vendors ?? []).map((row) => [row.id, row.business_name]));
  let bookingVendorName = booking.assigned_vendor_id
    ? vendorMap.get(booking.assigned_vendor_id) ?? null
    : null;
  if (booking.assigned_vendor_id && !bookingVendorName) {
    const { data: assignedVendor } = await supabase
      .from('vendors')
      .select('business_name')
      .eq('id', booking.assigned_vendor_id)
      .maybeSingle();
    if (assignedVendor) {
      vendorMap.set(booking.assigned_vendor_id, assignedVendor.business_name);
      bookingVendorName = assignedVendor.business_name;
    }
  }
  const ambulanceMap = new Map((requestAmbulances ?? []).map((row) => [row.id, row]));

  // The assigned ambulance may not appear in the request rows (e.g. changed
  // after acceptance), so fetch it separately when needed.
  const { data: assignedDetailRow } = booking.assigned_ambulance_id
    ? await supabase
        .from('ambulances')
        .select('vehicle_number, model, driver_name, driver_phone, availability, vendor_id')
        .eq('id', booking.assigned_ambulance_id)
        .maybeSingle()
    : { data: null };

  let assignedVendorName: string | null = null;
  if (assignedDetailRow?.vendor_id) {
    const known = vendorMap.get(assignedDetailRow.vendor_id);
    if (known) {
      assignedVendorName = known;
    } else {
      const { data: assignedVendor } = await supabase
        .from('vendors')
        .select('business_name')
        .eq('id', assignedDetailRow.vendor_id)
        .maybeSingle();
      assignedVendorName = assignedVendor?.business_name ?? null;
    }
  }

  const { data: location } = booking.assigned_ambulance_id
    ? await supabase
        .from('ambulance_locations')
        .select('ambulance_id, lat, lng, heading, speed, updated_at')
        .eq('ambulance_id', booking.assigned_ambulance_id)
        .maybeSingle()
    : { data: null };

  const refundRows = refunds ?? [];
  const ambulanceLabel = (id: string | null | undefined) => {
    if (!id) return null;
    const row = ambulanceMap.get(id);
    return row ? row.vehicle_number : null;
  };

  const data: BookingDetailData = {
    booking: {
      id: booking.id,
      tracking_token: booking.tracking_token,
      customer_name: booking.customer_name,
      customer_phone: booking.customer_phone,
      pickup_address: booking.pickup_address,
      pickup_lat: booking.pickup_lat,
      pickup_lng: booking.pickup_lng,
      destination_text: booking.destination_text,
      destination_lat: booking.destination_lat,
      destination_lng: booking.destination_lng,
      distance_km: booking.distance_km,
      estimated_fare: booking.estimated_fare,
      booking_fee: booking.booking_fee,
      status: booking.status,
      assigned_vendor_id: booking.assigned_vendor_id,
      assigned_ambulance_id: booking.assigned_ambulance_id,
      refund_flagged: booking.refund_flagged,
      cancellation_reason: booking.cancellation_reason,
      search_started_at: booking.search_started_at,
      created_at: booking.created_at,
      accepted_at: booking.accepted_at,
      on_the_way_at: booking.on_the_way_at,
      arrived_at: booking.arrived_at,
      picked_up_at: booking.picked_up_at,
      completed_at: booking.completed_at,
      cancelled_at: booking.cancelled_at
    },
    categoryName: category?.name || 'Ambulance',
    hospitalName: hospital?.name || null,
    assignedVendorName: bookingVendorName,
    assignable,
    ambulance: assignedDetailRow
      ? {
          id: booking.assigned_ambulance_id ?? '',
          vehicleNumber: assignedDetailRow.vehicle_number,
          model: assignedDetailRow.model,
          driverName: assignedDetailRow.driver_name,
          driverPhone: assignedDetailRow.driver_phone,
          vendorName: assignedVendorName,
          availability: assignedDetailRow.availability
        }
      : null,
    location: location
      ? {
          ambulance_id: location.ambulance_id,
          lat: location.lat,
          lng: location.lng,
          heading: location.heading,
          speed: location.speed,
          updated_at: location.updated_at
        }
      : null,
    payment: payment
      ? {
          id: payment.id,
          status: payment.status,
          amount: payment.amount,
          razorpay_payment_id: payment.razorpay_payment_id,
          created_at: payment.created_at
        }
      : null,
    refund: refundRows[0]
      ? {
          amount: refundRows[0].amount,
          status: refundRows[0].status,
          created_at: refundRows[0].created_at
        }
      : null,
    refunds: refundRows.map((row) => ({
      id: row.id,
      amount: row.amount,
      status: row.status,
      reason: row.reason,
      created_at: row.created_at
    })),
    requests: requestRows.map((row) => ({
      id: row.id,
      vendorName: row.vendor_id ? (vendorMap.get(row.vendor_id) ?? null) : null,
      ambulanceLabel:
        ambulanceLabel(row.ambulance_id) ?? ambulanceLabel(row.suggested_ambulance_id),
      status: row.status,
      distanceKm: row.distance_km,
      sentAt: row.sent_at,
      respondedAt: row.responded_at
    }))
  };

  return <AdminBookingDetail data={data} serverNow={Date.now()} />;
}
