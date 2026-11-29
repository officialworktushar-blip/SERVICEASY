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
    { data: responder },
    { data: payment },
    { data: refund }
  ] = await Promise.all([
    supabase
      .from('ambulance_categories')
      .select('name')
      .eq('id', booking.category_id)
      .maybeSingle(),
    booking.hospital_id
      ? supabase.from('hospitals').select('name').eq('id', booking.hospital_id).maybeSingle()
      : Promise.resolve({ data: null }),
    booking.assigned_responder_id
      ? supabase
          .from('responders')
          .select('id, profile_id, status, vehicle_number')
          .eq('id', booking.assigned_responder_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('payments')
      .select('status, amount, razorpay_payment_id, created_at')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('refunds')
      .select('amount, status, created_at')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
  ]);

  const { data: profile } = responder?.profile_id
    ? await supabase
        .from('profiles')
        .select('full_name, phone')
        .eq('id', responder.profile_id)
        .maybeSingle()
    : { data: null };

  const { data: location } = responder
    ? await supabase
        .from('responder_locations')
        .select('responder_id, lat, lng, heading, speed, updated_at')
        .eq('responder_id', responder.id)
        .maybeSingle()
    : { data: null };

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
    responder: responder
      ? {
          id: responder.id,
          name: profile?.full_name || null,
          phone: profile?.phone || null,
          vehicle_number: responder.vehicle_number,
          status: responder.status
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
          status: payment.status,
          amount: payment.amount,
          razorpay_payment_id: payment.razorpay_payment_id,
          created_at: payment.created_at
        }
      : null,
    refund: refund
      ? {
          amount: refund.amount,
          status: refund.status,
          created_at: refund.created_at
        }
      : null
  };

  return <AdminBookingDetail data={data} serverNow={Date.now()} />;
}
