import { notFound } from 'next/navigation';
import { z } from 'zod';
import { TripView } from '@/components/responder/trip-view';
import { getCurrentDriverAmbulance, logAuthRedirect } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Trip details' };

export const dynamic = 'force-dynamic';

export default async function ResponderTripPage({
  params
}: {
  params: { id: string };
}) {
  const bookingId = z.string().uuid().safeParse(params.id);
  if (!bookingId.success) notFound();

  const driver = await getCurrentDriverAmbulance();
  if (!driver) {
    logAuthRedirect('driver_trip_missing', { path: `/responder/trip/${params.id}` });
    notFound();
  }

  const supabase = createClient();
  const { data: booking, error } = await supabase
    .from('bookings')
    .select(
      'id, status, customer_name, customer_phone, pickup_address, pickup_lat, pickup_lng, destination_text, destination_lat, destination_lng, distance_km, estimated_fare, created_at, accepted_at, on_the_way_at, arrived_at, picked_up_at, completed_at, cancelled_at'
    )
    .eq('id', bookingId.data)
    .eq('assigned_ambulance_id', driver.ambulance.id)
    .maybeSingle();

  if (error || !booking) notFound();

  return (
    <TripView
      ambulanceId={driver.ambulance.id}
      trip={{
        id: booking.id,
        status: booking.status,
        customerName: booking.customer_name,
        customerPhone: booking.customer_phone,
        pickupAddress: booking.pickup_address,
        pickupLat: Number(booking.pickup_lat),
        pickupLng: Number(booking.pickup_lng),
        destinationText: booking.destination_text,
        destinationLat:
          booking.destination_lat === null ? null : Number(booking.destination_lat),
        destinationLng:
          booking.destination_lng === null ? null : Number(booking.destination_lng),
        distanceKm: Number(booking.distance_km || 0),
        estimatedFare: Number(booking.estimated_fare || 0),
        createdAt: booking.created_at,
        acceptedAt: booking.accepted_at,
        onTheWayAt: booking.on_the_way_at,
        arrivedAt: booking.arrived_at,
        pickedUpAt: booking.picked_up_at,
        completedAt: booking.completed_at,
        cancelledAt: booking.cancelled_at
      }}
    />
  );
}
