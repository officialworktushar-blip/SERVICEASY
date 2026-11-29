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
    { data: requests },
    { data: candidates }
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
      .select('id, responder_id, status, distance_km, sent_at, responded_at')
      .eq('booking_id', booking.id)
      .order('sent_at', { ascending: false }),
    supabase
      .from('responders')
      .select('id, profile_id, status, vehicle_number, category_id')
      .eq('approval_status', 'approved')
      .eq('status', 'available')
      .eq('category_id', booking.category_id)
  ]);

  const requestRows = requests ?? [];
  const candidateRows = candidates ?? [];
  const responderIds = [
    ...new Set(
      [
        booking.assigned_responder_id,
        ...requestRows.map((row) => row.responder_id),
        ...candidateRows.map((row) => row.id)
      ].filter((id): id is string => Boolean(id))
    )
  ];
  const { data: responders } = responderIds.length
    ? await supabase
        .from('responders')
        .select('id, profile_id, status, vehicle_number, category_id')
        .in('id', responderIds)
    : { data: [] };
  const responderMap = new Map((responders ?? []).map((row) => [row.id, row]));
  const profileIds = [...new Set((responders ?? []).map((row) => row.profile_id))];
  const { data: profiles } = profileIds.length
    ? await supabase.from('profiles').select('id, full_name, phone').in('id', profileIds)
    : { data: [] };
  const profileMap = new Map((profiles ?? []).map((row) => [row.id, row]));
  const responderName = (responderId: string | null) => {
    if (!responderId) return null;
    const responder = responderMap.get(responderId);
    return responder ? profileMap.get(responder.profile_id)?.full_name || null : null;
  };

  const assigned = booking.assigned_responder_id ? responderMap.get(booking.assigned_responder_id) : undefined;
  const { data: location } = assigned
    ? await supabase
        .from('responder_locations')
        .select('responder_id, lat, lng, heading, speed, updated_at')
        .eq('responder_id', assigned.id)
        .maybeSingle()
    : { data: null };

  const refundRows = refunds ?? [];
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
      assigned_responder_id: booking.assigned_responder_id,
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
    responder: assigned
      ? {
          id: assigned.id,
          name: profileMap.get(assigned.profile_id)?.full_name || null,
          phone: profileMap.get(assigned.profile_id)?.phone || null,
          vehicle_number: assigned.vehicle_number,
          status: assigned.status
        }
      : null,
    location: location
      ? {
          responder_id: location.responder_id,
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
    candidates: candidateRows.map((row) => ({
      id: row.id,
      name: profileMap.get(row.profile_id)?.full_name || null,
      vehicleNumber: row.vehicle_number,
      status: row.status
    })),
    requests: requestRows.map((row) => ({
      id: row.id,
      responderName: responderName(row.responder_id),
      status: row.status,
      distanceKm: row.distance_km,
      sentAt: row.sent_at,
      respondedAt: row.responded_at
    }))
  };

  return <AdminBookingDetail data={data} serverNow={Date.now()} />;
}
