'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  Navigation2,
  PhoneCall,
  Share2,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { MapView, type MapMarker, type MapPolyline } from '@/src/components/map/map-view';
import type { LatLng } from '@/src/lib/maps/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/state';
import { createClient } from '@/lib/supabase/client';
import type { BookingStatus, PaymentStatus, ResponderStatus } from '@/lib/supabase/types';
import { cn, formatCurrency } from '@/lib/utils';

type TrackingData = {
  id: string;
  tracking_token: string;
  status: BookingStatus;
  customer_name: string;
  category: { name: string; description: string; icon: string };
  pickup: { lat: number; lng: number; address: string };
  destination: { name: string; address: string; lat: number | null; lng: number | null };
  distance_km: number;
  estimated_fare: number;
  booking_fee: number;
  search: { radius_km: number; started_at: string | null };
  timestamps: {
    created_at: string;
    accepted_at: string | null;
    on_the_way_at: string | null;
    arrived_at: string | null;
    picked_up_at: string | null;
    completed_at: string | null;
    cancelled_at: string | null;
  };
  responder: {
    name: string | null;
    phone: string | null;
    vehicle_number: string;
    status: ResponderStatus;
  } | null;
  payment: {
    status: PaymentStatus;
    amount: number;
    razorpay_payment_id: string | null;
    created_at: string;
  } | null;
};

type LiveLocation = {
  responder_id: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updated_at: string;
};

const liveLocationSchema = z.object({
  responder_id: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().nullable().optional(),
  speed: z.number().nullable().optional(),
  updated_at: z.string()
});

const trackingBroadcastSchema = z
  .object({
    status: z
      .enum([
        'pending_payment',
        'searching',
        'accepted',
        'on_the_way',
        'arrived',
        'picked_up',
        'completed',
        'cancelled',
        'no_ambulance_found'
      ])
      .optional(),
    timestamps: z
      .object({
        created_at: z.string(),
        accepted_at: z.string().nullable(),
        on_the_way_at: z.string().nullable(),
        arrived_at: z.string().nullable(),
        picked_up_at: z.string().nullable(),
        completed_at: z.string().nullable(),
        cancelled_at: z.string().nullable()
      })
      .optional(),
    responder_id: z.string().uuid().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    heading: z.number().nullable().optional(),
    speed: z.number().nullable().optional(),
    updated_at: z.string().optional()
  })
  .passthrough();

const cancelResultSchema = z.object({
  ok: z.boolean(),
  status: z.string(),
  refund_flagged: z.boolean().optional(),
  message: z.string().optional()
});

const trackingStatuses: BookingStatus[] = [
  'pending_payment',
  'searching',
  'accepted',
  'on_the_way',
  'arrived',
  'picked_up',
  'completed'
];

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata'
});

function formatDate(value: string | null) {
  return value ? dateFormatter.format(new Date(value)) : 'Pending';
}

function haversineKm(from: LatLng, to: LatLng) {
  const radius = 6371;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(a)));
}

function etaMinutes(distanceKm: number) {
  return Math.max(1, Math.round((distanceKm / 30) * 60));
}

function extractBroadcastRecord(payload: unknown) {
  if (!payload || typeof payload !== 'object') return null;

  const envelope = payload as { payload?: unknown; new?: unknown; record?: unknown };
  const inner =
    envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : payload;
  const value = inner as { new?: unknown; record?: unknown };

  return value.new ?? value.record ?? inner;
}

export function BookingTracker({ booking, supportPhone }: { booking: TrackingData; supportPhone: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [timestamps, setTimestamps] = useState(booking.timestamps);
  const [location, setLocation] = useState<LiveLocation | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleBroadcast = useCallback((payload: unknown) => {
    const parsed = trackingBroadcastSchema.safeParse(extractBroadcastRecord(payload));
    if (!parsed.success) return;

    if (parsed.data.status) setStatus(parsed.data.status);
    const nextTimestamps = parsed.data.timestamps;
    if (nextTimestamps) {
      setTimestamps((current) => ({ ...current, ...nextTimestamps }));
    }

    if (
      typeof parsed.data.lat === 'number' &&
      typeof parsed.data.lng === 'number' &&
      parsed.data.updated_at
    ) {
      setLocation({
        responder_id: parsed.data.responder_id || booking.responder?.vehicle_number || 'ambulance',
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        heading: parsed.data.heading ?? null,
        speed: parsed.data.speed ?? null,
        updated_at: parsed.data.updated_at
      });
    }
  }, [booking.responder?.vehicle_number]);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    void supabase
      .rpc('get_booking_live_location', { p_token: booking.tracking_token })
      .then(({ data, error }) => {
        if (!active || error) return;
        const parsed = liveLocationSchema.safeParse(data);
        if (parsed.success) {
          setLocation({
            responder_id: parsed.data.responder_id,
            lat: parsed.data.lat,
            lng: parsed.data.lng,
            heading: parsed.data.heading ?? null,
            speed: parsed.data.speed ?? null,
            updated_at: parsed.data.updated_at
          });
        }
      });

    const channel = supabase
      .channel(`booking:${booking.tracking_token}`, { config: { private: true } })
      .on('broadcast', { event: 'UPDATE' }, handleBroadcast)
      .on('broadcast', { event: 'INSERT' }, handleBroadcast)
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [booking.tracking_token, handleBroadcast]);

  const destination: LatLng | null =
    booking.destination.lat !== null &&
    booking.destination.lng !== null &&
    Number.isFinite(booking.destination.lat) &&
    Number.isFinite(booking.destination.lng)
      ? { lat: booking.destination.lat, lng: booking.destination.lng }
      : null;

  const pickup = { lat: booking.pickup.lat, lng: booking.pickup.lng };
  const ambulance = location ? { lat: location.lat, lng: location.lng } : null;
  const showAmbulance = status === 'accepted' || status === 'on_the_way' || status === 'arrived' || status === 'picked_up';

  const mapCenter = showAmbulance && ambulance ? ambulance : pickup;

  const markers = useMemo<MapMarker[]>(() => {
    const values: MapMarker[] = [
      {
        id: 'pickup',
        position: pickup,
        label: 'Pickup',
        detail: booking.pickup.address,
        variant: 'pickup'
      }
    ];

    if (destination) {
      values.push({
        id: 'destination',
        position: destination,
        label: 'Destination',
        detail: booking.destination.name || booking.destination.address,
        variant: 'hospital'
      });
    }

    if (showAmbulance && ambulance) {
      values.push({
        id: 'ambulance',
        position: ambulance,
        label: 'Your ambulance',
        detail: location ? `Updated ${formatDate(location.updated_at)}` : undefined,
        variant: 'ambulance',
        heading: location?.heading ?? null
      });
    }

    return values;
  }, [ambulance, booking.destination.address, booking.destination.name, booking.pickup.address, destination, location, pickup, showAmbulance]);

  const polylines = useMemo<MapPolyline[]>(() => {
    const points: LatLng[] = [];
    if (showAmbulance && ambulance) points.push(ambulance);
    if (status !== 'picked_up' && status !== 'completed') points.push(pickup);
    if (destination) points.push(destination);
    return points.length >= 2 ? [{ id: 'route', points, color: '#d7263d' }] : [];
  }, [ambulance, destination, pickup, showAmbulance, status]);

  const eta = useMemo(() => {
    if (status === 'completed' || status === 'cancelled' || status === 'no_ambulance_found') return null;
    if (status === 'searching' || status === 'pending_payment') return null;

    if (status === 'picked_up' && ambulance && destination) {
      return etaMinutes(haversineKm(ambulance, destination));
    }

    if (ambulance && status !== 'arrived') {
      return etaMinutes(haversineKm(ambulance, pickup));
    }

    return etaMinutes(booking.distance_km);
  }, [ambulance, booking.distance_km, destination, pickup, status]);

  const canCancel = status === 'pending_payment' || status === 'searching';
  const refundState =
    status === 'no_ambulance_found' ||
    booking.payment?.status === 'refunded' ||
    booking.payment?.status === 'partially_refunded';

  const shareTracking = useCallback(async () => {
    const url = window.location.href;
    if ('share' in navigator) {
      try {
        await navigator.share({ title: 'SERVICEASY ambulance tracking', url });
        return;
      } catch {
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setNotice('Tracking link copied.');
    } catch {
      setNotice(url);
    }
  }, []);

  const cancelBooking = useCallback(async () => {
    if (!window.confirm('Cancel this booking?')) return;

    setBusy(true);
    const supabase = createClient();
    const { data, error } = await supabase.rpc('cancel_booking_by_token', {
      p_token: booking.tracking_token,
      p_reason: 'Cancelled by customer'
    });
    const parsed = cancelResultSchema.safeParse(data);

    if (error || !parsed.success || !parsed.data.ok) {
      setNotice(parsed.success ? parsed.data.message || 'Could not cancel this booking.' : 'Could not cancel this booking.');
      setBusy(false);
      return;
    }

    setStatus('cancelled');
    setTimestamps((current) => ({ ...current, cancelled_at: new Date().toISOString() }));
    setNotice(
      parsed.data.refund_flagged
        ? 'Booking cancelled. Your refund will be processed.'
        : 'Booking cancelled.'
    );
    setBusy(false);
    router.refresh();
  }, [booking.tracking_token, router]);

  const statusMessage =
    status === 'searching'
      ? `Searching ambulances within ${booking.search.radius_km} km of your pickup`
      : status === 'accepted'
        ? 'An ambulance has accepted your booking'
        : status === 'on_the_way'
          ? 'Your ambulance is on the way'
          : status === 'arrived'
            ? 'Your ambulance has arrived at the pickup point'
            : status === 'picked_up'
              ? 'Patient picked up — heading to the hospital'
              : status === 'completed'
                ? 'Trip completed'
                : status === 'cancelled'
                  ? 'Booking cancelled'
                  : status === 'no_ambulance_found'
                    ? 'No ambulance was available'
                    : 'Waiting for payment confirmation';

  return (
    <div className="space-y-4">
      {notice && (
        <Alert>
          <AlertTitle>Update</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {status === 'searching' && (
        <Alert variant="emergency">
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertTitle>Finding an ambulance</AlertTitle>
          <AlertDescription>{statusMessage}. Keep this page open for live updates.</AlertDescription>
        </Alert>
      )}

      {refundState && (
        <Alert>
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle>Refund status</AlertTitle>
          <AlertDescription>
            No ambulance charge is kept when dispatch fails. Refunds are processed to the original payment method.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{booking.category.name}</CardTitle>
              <StatusBadge status={status} />
            </div>
            <CardDescription>{statusMessage}</CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={shareTracking}>
            <Share2 className="h-4 w-4" />
            Share
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-72 overflow-hidden rounded-lg border border-navy-100 sm:h-96">
            <MapView
              center={mapCenter}
              markers={markers}
              polylines={polylines}
              fitTo={[pickup, ...(destination ? [destination] : []), ...(showAmbulance && ambulance ? [ambulance] : [])]}
              className="h-full rounded-none border-0"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-navy-100 p-3">
              <p className="text-xs text-navy-400">Estimated arrival</p>
              <p className="mt-1 text-lg font-bold">{eta ? `${eta} min` : 'Updating'}</p>
            </div>
            <div className="rounded-lg border border-navy-100 p-3">
              <p className="text-xs text-navy-400">Distance</p>
              <p className="mt-1 text-lg font-bold">{booking.distance_km} km</p>
            </div>
            <div className="rounded-lg border border-navy-100 p-3">
              <p className="text-xs text-navy-400">Trip estimate</p>
              <p className="mt-1 text-lg font-bold">{formatCurrency(booking.estimated_fare)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {booking.responder && (status === 'accepted' || status === 'on_the_way' || status === 'arrived' || status === 'picked_up') && (
        <Card>
          <CardHeader>
            <CardTitle>Your responder</CardTitle>
            <CardDescription>Live location updates as the ambulance moves.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-navy-100 text-sm font-bold text-navy">
                {(booking.responder.name || 'R')
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div>
                <p className="font-semibold">{booking.responder.name || 'Responder'}</p>
                <p className="text-xs text-navy-400">
                  {booking.category.name} · {booking.responder.vehicle_number}
                </p>
                {location && (
                  <p className="mt-1 text-xs text-navy-400">
                    Located {formatDate(location.updated_at)}
                  </p>
                )}
              </div>
            </div>
            {booking.responder.phone && (
              <Button asChild variant="emergency" size="sm">
                <a href={`tel:${booking.responder.phone.replace(/[^\d+]/g, '')}`}>
                  <PhoneCall className="h-4 w-4" />
                  Call responder
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Booking details</CardTitle>
          <CardDescription>Shared securely with your assigned responder.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-navy-400">Pickup</p>
            <p className="font-semibold">{booking.pickup.address}</p>
          </div>
          <div>
            <p className="text-xs text-navy-400">Destination</p>
            <p className="font-semibold">{booking.destination.name || booking.destination.address}</p>
          </div>
          <div>
            <p className="text-xs text-navy-400">Contact</p>
            <p className="font-semibold">{booking.customer_name}</p>
          </div>
          <div>
            <p className="text-xs text-navy-400">Booking fee</p>
            <p className="font-semibold">{formatCurrency(booking.booking_fee)}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle>Status timeline</CardTitle>
              <CardDescription>Updates automatically as the trip progresses.</CardDescription>
            </div>
            <Badge variant="outline">Live</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {trackingStatuses.map((item, index) => {
              const key = item === 'pending_payment' ? 'created_at' : item === 'searching' ? 'started_at' : null;
              const value = key
                ? key === 'started_at'
                  ? booking.search.started_at
                  : timestamps.created_at
                : item === 'accepted'
                  ? timestamps.accepted_at
                  : item === 'on_the_way'
                    ? timestamps.on_the_way_at
                    : item === 'arrived'
                      ? timestamps.arrived_at
                      : item === 'picked_up'
                        ? timestamps.picked_up_at
                        : timestamps.completed_at;
              const currentIndex = trackingStatuses.indexOf(status);
              const done = Boolean(value) || (status !== 'cancelled' && status !== 'no_ambulance_found' && index < currentIndex);
              const active = status === item || (status === 'searching' && item === 'searching');

              return (
                <li key={item} className="flex items-center justify-between gap-4 border-b border-navy-50 pb-2 text-sm last:border-0">
                  <span className={cn('flex items-center gap-2 font-medium', !done && 'text-navy-400')}>
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : active && status === 'searching' ? (
                      <Loader2 className="h-4 w-4 animate-spin text-emergency" />
                    ) : (
                      <span className="h-4 w-4 rounded-full border border-navy-200" />
                    )}
                    {item === 'pending_payment' ? 'Booking created' : item.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs text-navy-400">{formatDate(value)}</span>
                </li>
              );
            })}
            {(status === 'cancelled' || status === 'no_ambulance_found') && (
              <li className="flex items-center justify-between gap-4 text-sm">
                <span className="flex items-center gap-2 font-medium text-emergency">
                  <XCircle className="h-4 w-4" />
                  {status === 'cancelled' ? 'Booking cancelled' : 'No ambulance found'}
                </span>
                <span className="text-xs text-navy-400">
                  {formatDate(timestamps.cancelled_at || booking.timestamps.created_at)}
                </span>
              </li>
            )}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Need to cancel?</CardTitle>
          <CardDescription>
            {canCancel
              ? 'You can cancel before an ambulance accepts. After acceptance, call support to cancel safely.'
              : 'Cancellation after dispatch is handled by support so the responder can be reassigned.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {canCancel ? (
            <Button type="button" variant="outline" disabled={busy} onClick={cancelBooking}>
              Cancel booking
            </Button>
          ) : (
            <Button asChild variant="outline">
              <a href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`}>
                <PhoneCall className="h-4 w-4" />
                Call support
              </a>
            </Button>
          )}
          <span className="text-xs text-navy-400">Support: {supportPhone}</span>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-2 rounded-lg border border-navy-100 bg-white p-4 text-sm">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
          <span>{booking.pickup.address}</span>
        </div>
        <div className="flex items-start gap-2 rounded-lg border border-navy-100 bg-white p-4 text-sm">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-navy-400" />
          <span>Booked {formatDate(timestamps.created_at)}</span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-navy-400">
        <Navigation2 className="h-3.5 w-3.5" />
        Live updates require this page to stay open.
      </div>
    </div>
  );
}
