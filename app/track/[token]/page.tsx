import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { CallFallback } from '@/components/booking/call-fallback';
import { PageHeader, StatusBadge } from '@/components/shared/state';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';
import { formatCurrency } from '@/lib/utils';
import { trackingTokenSchema } from '@/lib/validation';

export const metadata: Metadata = { title: 'Track booking' };
export const dynamic = 'force-dynamic';

const trackingSchema = z.object({
  id: z.string().uuid(),
  tracking_token: z.string(),
  status: z.string(),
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
      status: z.string()
    })
    .nullable(),
  payment: z
    .object({
      status: z.string(),
      amount: z.coerce.number(),
      razorpay_payment_id: z.string().nullable(),
      created_at: z.string()
    })
    .nullable()
});

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Pending';
}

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

  const value = booking.data;
  const timeline = [
    { label: 'Booking created', value: value.timestamps.created_at },
    { label: 'Search started', value: value.search.started_at },
    { label: 'Responder accepted', value: value.timestamps.accepted_at },
    { label: 'On the way', value: value.timestamps.on_the_way_at },
    { label: 'Arrived', value: value.timestamps.arrived_at },
    { label: 'Patient picked up', value: value.timestamps.picked_up_at },
    { label: 'Completed', value: value.timestamps.completed_at }
  ];

  return (
    <main className="container max-w-3xl py-6 sm:py-10">
      <div className="space-y-4">
        <PageHeader
          title={`Booking ${value.tracking_token.slice(0, 8)}`}
          description="Live tracking will appear here in the next phase. Your reservation details are below."
        />
        <CallFallback phone={supportPhone} />

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>{value.category.name}</CardTitle>
              <CardDescription>{value.category.description}</CardDescription>
            </div>
            <StatusBadge status={value.status} />
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-navy-400">Pickup</p>
              <p className="font-semibold">{value.pickup.address}</p>
            </div>
            <div>
              <p className="text-xs text-navy-400">Destination</p>
              <p className="font-semibold">{value.destination.name || value.destination.address}</p>
            </div>
            <div>
              <p className="text-xs text-navy-400">Estimated distance</p>
              <p className="font-semibold">{value.distance_km} km</p>
            </div>
            <div>
              <p className="text-xs text-navy-400">Estimated trip fare</p>
              <p className="font-semibold">{formatCurrency(value.estimated_fare)}</p>
            </div>
            <div>
              <p className="text-xs text-navy-400">Booking fee</p>
              <p className="font-semibold">{formatCurrency(value.booking_fee)}</p>
            </div>
            <div>
              <p className="text-xs text-navy-400">Contact</p>
              <p className="font-semibold">{value.customer_name}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status timeline</CardTitle>
            <CardDescription>Each milestone updates automatically as the trip progresses.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {timeline.map((item) => (
                <li key={item.label} className="flex items-center justify-between gap-4 border-b border-navy-50 pb-2 text-sm last:border-0">
                  <span className="font-medium">{item.label}</span>
                  <span className="text-xs text-navy-400">{formatDate(item.value)}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        {value.responder && (
          <Card>
            <CardHeader>
              <CardTitle>Assigned responder</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <p className="font-semibold">{value.responder.name || 'Responder'}</p>
              <p className="text-xs text-navy-400">
                {value.responder.vehicle_number} · {value.responder.phone || 'Phone hidden'}
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
