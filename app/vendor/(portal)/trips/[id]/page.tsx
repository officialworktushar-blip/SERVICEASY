import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/state';
import { VendorTripView } from '@/components/vendor/vendor-trip-view';
import { requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatDateTime } from '@/lib/utils';

export const metadata = { title: 'Trip' };
export const dynamic = 'force-dynamic';

type Props = {
  params: { id: string };
};

export default async function VendorTripPage({ params }: Props) {
  const context = await requireVendor();
  const admin = createAdminClient();

  const { data: booking, error: bookingError } = await admin
    .from('bookings')
    .select(
      'id, tracking_token, status, customer_name, customer_phone, category_id, pickup_address, pickup_lat, pickup_lng, destination_text, destination_lat, destination_lng, hospital_id, distance_km, estimated_fare, booking_fee, assigned_ambulance_id, created_at, completed_at'
    )
    .eq('id', params.id)
    .eq('assigned_vendor_id', context.vendor.id)
    .maybeSingle();

  if (bookingError) {
    console.error('[vendor/trip] failed to load booking', {
      step: 'bookings.select',
      userId: context.user.id,
      vendorId: context.vendor.id,
      bookingId: params.id,
      message: bookingError.message,
      code: errorFieldValue(bookingError, 'code')
    });
    return (
      <div className="space-y-4">
        <PageHeader title="Trip" description="This trip could not be loaded." />
        <Button asChild variant="outline" size="sm">
          <Link href="/vendor/bookings">
            <ArrowLeft className="h-4 w-4" /> Back to bookings
          </Link>
        </Button>
      </div>
    );
  }

  if (!booking) notFound();

  const [categoryResult, hospitalResult, ambulanceResult, locationResult, fleetResult] =
    await Promise.all([
      admin
        .from('ambulance_categories')
        .select('name')
        .eq('id', booking.category_id)
        .maybeSingle(),
      booking.hospital_id
        ? admin
            .from('hospitals')
            .select('name')
            .eq('id', booking.hospital_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      booking.assigned_ambulance_id
        ? admin
            .from('ambulances')
            .select('id, vehicle_number, model, driver_name, driver_phone, availability, category_id')
            .eq('id', booking.assigned_ambulance_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      booking.assigned_ambulance_id
        ? admin
            .from('ambulance_locations')
            .select('lat, lng, heading, speed, updated_at')
            .eq('ambulance_id', booking.assigned_ambulance_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      booking.status === 'accepted'
        ? admin
            .from('ambulances')
            .select('id, vehicle_number, model, availability')
            .eq('vendor_id', context.vendor.id)
            .eq('category_id', booking.category_id)
            .eq('is_active', true)
            .eq('verification_status', 'approved')
            .neq('id', booking.assigned_ambulance_id ?? '')
        : Promise.resolve({ data: [], error: null })
    ]);

  if (categoryResult.error) {
    console.error('[vendor/trip] failed to load category', {
      step: 'ambulance_categories.select',
      bookingId: booking.id,
      message: categoryResult.error.message,
      code: errorFieldValue(categoryResult.error, 'code')
    });
  }
  if (hospitalResult.error) {
    console.error('[vendor/trip] failed to load hospital', {
      step: 'hospitals.select',
      bookingId: booking.id,
      message: hospitalResult.error.message,
      code: errorFieldValue(hospitalResult.error, 'code')
    });
  }
  if (ambulanceResult.error) {
    console.error('[vendor/trip] failed to load ambulance', {
      step: 'ambulances.select',
      bookingId: booking.id,
      message: ambulanceResult.error.message,
      code: errorFieldValue(ambulanceResult.error, 'code')
    });
  }
  if (locationResult.error) {
    console.error('[vendor/trip] failed to load live location', {
      step: 'ambulance_locations.select',
      bookingId: booking.id,
      message: locationResult.error.message,
      code: errorFieldValue(locationResult.error, 'code')
    });
  }
  if (fleetResult.error) {
    console.error('[vendor/trip] failed to load fleet options', {
      step: 'ambulances.select.options',
      bookingId: booking.id,
      message: fleetResult.error.message,
      code: errorFieldValue(fleetResult.error, 'code')
    });
  }

  const eligibleAmbulances = (fleetResult.data ?? [])
    .filter((item) => item.availability === 'available')
    .map((item) => ({
      id: item.id,
      vehicleNumber: item.vehicle_number,
      model: item.model
    }));

  const liveLocation = locationResult.data
    ? {
        lat: locationResult.data.lat,
        lng: locationResult.data.lng,
        heading: locationResult.data.heading,
        speed: locationResult.data.speed,
        updatedAt: locationResult.data.updated_at
      }
    : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Trip · ${booking.customer_name}`}
        description={`Created ${formatDateTime(booking.created_at)} · ${booking.status.replace(/_/g, ' ')}`}
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/vendor/bookings">
              <ArrowLeft className="h-4 w-4" /> Back
            </Link>
          </Button>
        }
      />
      <VendorTripView
        booking={{
          id: booking.id,
          status: booking.status,
          customerName: booking.customer_name,
          customerPhone: booking.customer_phone,
          pickupAddress: booking.pickup_address,
          pickupLat: booking.pickup_lat,
          pickupLng: booking.pickup_lng,
          destinationText: booking.destination_text,
          destinationLat: booking.destination_lat,
          destinationLng: booking.destination_lng,
          distanceKm: Number(booking.distance_km || 0),
          estimatedFare: Number(booking.estimated_fare || 0),
          bookingFee: Number(booking.booking_fee || 0),
          categoryName: categoryResult.data?.name ?? 'Ambulance',
          hospitalName: hospitalResult.data?.name ?? booking.destination_text
        }}
        ambulance={
          ambulanceResult.data
            ? {
                id: ambulanceResult.data.id,
                vehicleNumber: ambulanceResult.data.vehicle_number,
                model: ambulanceResult.data.model,
                driverName: ambulanceResult.data.driver_name,
                driverPhone: ambulanceResult.data.driver_phone,
                availability: ambulanceResult.data.availability
              }
            : null
        }
        liveLocation={liveLocation}
        eligibleAmbulances={eligibleAmbulances}
        ambulanceId={booking.assigned_ambulance_id}
      />
    </div>
  );
}
