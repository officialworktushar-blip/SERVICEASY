import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { BookingTracker } from '@/components/track/booking-tracker';
import { CallFallback } from '@/components/booking/call-fallback';
import { PageHeader } from '@/components/shared/state';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';
import { trackingTokenSchema } from '@/lib/validation';

export const metadata: Metadata = { title: 'Track booking' };
export const dynamic = 'force-dynamic';

const trackingSchema = z.object({
  id: z.string().uuid(),
  tracking_token: z.string(),
  status: z.enum([
    'pending_payment',
    'searching',
    'accepted',
    'on_the_way',
    'arrived',
    'picked_up',
    'completed',
    'cancelled',
    'no_ambulance_found'
  ]),
  customer_name: z.string(),
  category: z.object({
    name: z.string(),
    description: z.string(),
    icon: z.string()
  }),
  pickup: z.object({ lat: z.coerce.number(), lng: z.coerce.number(), address: z.string() }),
  destination: z.object({
    name: z.string(),
    address: z.string(),
    lat: z.coerce.number().nullable(),
    lng: z.coerce.number().nullable()
  }),
  distance_km: z.coerce.number(),
  estimated_fare: z.coerce.number(),
  booking_fee: z.coerce.number(),
  search: z.object({
    radius_km: z.coerce.number(),
    started_at: z.string().nullable()
  }),
  timestamps: z.object({
    created_at: z.string(),
    accepted_at: z.string().nullable(),
    on_the_way_at: z.string().nullable(),
    arrived_at: z.string().nullable(),
    picked_up_at: z.string().nullable(),
    completed_at: z.string().nullable(),
    cancelled_at: z.string().nullable()
  }),
  responder: z
    .object({
      name: z.string().nullable(),
      phone: z.string().nullable(),
      vehicle_number: z.string(),
      status: z.enum(['offline', 'available', 'busy'])
    })
    .nullable(),
  payment: z
    .object({
      status: z.enum(['created', 'paid', 'failed', 'refunded', 'partially_refunded']),
      amount: z.coerce.number(),
      razorpay_payment_id: z.string().nullable(),
      created_at: z.string()
    })
    .nullable()
});

export default async function TrackBookingPage({ params }: { params: { token: string } }) {
  if (!trackingTokenSchema.safeParse(params.token).success) notFound();

  const supabase = createClient();
  const { data } = await supabase.rpc('get_booking_by_token', { p_token: params.token });
  if (!data) notFound();

  const booking = trackingSchema.safeParse(data);
  if (!booking.success) notFound();

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch {}

  return (
    <main className="container max-w-4xl py-6 sm:py-10">
      <div className="space-y-4">
        <PageHeader
          title={`Booking ${booking.data.tracking_token.slice(0, 8)}`}
          description="Follow your ambulance in real time and share this secure link with family."
        />
        <CallFallback phone={supportPhone} />
        <BookingTracker booking={booking.data} supportPhone={supportPhone} />
      </div>
    </main>
  );
}
