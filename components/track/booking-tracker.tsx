'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { BookingStatus, PaymentStatus } from '@/lib/supabase/types';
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
  vendor: {
    business_name: string;
    phone: string | null;
  } | null;
  ambulance: {
    vehicle_number: string;
    model: string | null;
    driver_name: string | null;
    driver_phone: string | null;
  } | null;
  ambulance_location: {
    lat: number;
    lng: number;
    heading: number | null;
    speed: number | null;
    updated_at: string;
  } | null;
  payment: {
    status: PaymentStatus;
    amount: number;
    razorpay_payment_id: string | null;
    created_at: string;
  } | null;
};

type LiveLocation = {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updated_at: string;
};

const pollPayloadSchema = z.object({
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
  ambulance_location: z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
      heading: z.coerce.number().nullable(),
      speed: z.coerce.number().nullable(),
      updated_at: z.string()
    })
    .nullable()
    .optional()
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

function etaMinutes(distanceKm: number, speedKmh?: number | null) {
  const speed = speedKmh && speedKmh > 5 ? speedKmh : 30;
  return Math.max(1, Math.round((distanceKm / speed) * 60));
}

const broadcastEnvelopeSchema = z.object({
  payload: z.unknown().optional(),
  new: z.unknown().optional(),
  record: z.unknown().optional()
});

function extractBroadcastRecord(payload: unknown) {
  const envelope = broadcastEnvelopeSchema.safeParse(payload);
  if (!envelope.success) return null;

  const inner =
    envelope.data.payload && typeof envelope.data.payload === 'object'
      ? envelope.data.payload
      : payload;
  const value = broadcastEnvelopeSchema.safeParse(inner);

  return value.success ? (value.data.new ?? value.data.record ?? inner) : inner;
}

export function BookingTracker({ booking, supportPhone }: { booking: TrackingData; supportPhone: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [timestamps, setTimestamps] = useState(booking.timestamps);
  const [location, setLocation] = useState<LiveLocation | null>(booking.ambulance_location);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleBroadcast = useCallback((payload: unknown) => {
    const parsed = trackingBroadcastSchema.safeParse(extractBroadcastRecord(payload));
    if (!parsed.success) return;

    if (parsed.data.status) setStatus(parsed.data.status);
    const nextTimestamps = parsed.data.timestamps;
    if (nextTimestamps) {
      setTimestamps((current) => ({ ...current, ...nextTimestamps }));
    }
  }, []);

  const isLiveStatus =
    status === 'accepted' ||
    status === 'on_the_way' ||
    status === 'arrived' ||
    status === 'picked_up';

  // Poll the token RPC for status and the ambulance's live position.
  useEffect(() => {
    if (!isLiveStatus) return;

    const supabase = createClient();
    let active = true;

    async function poll() {
      try {
        const { data, error } = await supabase.rpc('get_booking_by_token', {
          p_token: booking.tracking_token
        });
        if (!active) return;
        if (error) {
          console.error('[track] poll failed', {
            step: 'get_booking_by_token',
            message: error.message,
            code: error.code
          });
          return;
        }
        const parsed = pollPayloadSchema.safeParse(data);
        if (!parsed.success) return;

        if (parsed.data.status) setStatus(parsed.data.status);
        if (parsed.data.timestamps) {
          setTimestamps((current) => ({ ...current, ...parsed.data.timestamps }));
        }
        if (parsed.data.ambulance_location) {
          setLocation({
            lat: parsed.data.ambulance_location.lat,
            lng: parsed.data.ambulance_location.lng,
            heading: parsed.data.ambulance_location.heading ?? null,
            speed: parsed.data.ambulance_location.speed ?? null,
            updated_at: parsed.data.ambulance_location.updated_at
          });
        }
      } catch {
        // Transient network errors are retried on the next tick.
      }
    }

    void poll();
    const interval = window.setInterval(() => void poll(), 5000);

    const channel = supabase
      .channel(`booking:${booking.tracking_token}`, { config: { private: true } })
      .on('broadcast', { event: 'UPDATE' }, handleBroadcast)
      .on('broadcast', { event: 'INSERT' }, handleBroadcast)
      .subscribe();

    return () => {
      active = false;
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [booking.tracking_token, handleBroadcast, isLiveStatus]);

  const destinationLat = booking.destination.lat ?? null;
  const destinationLng = booking.destination.lng ?? null;
  const pickupLat = booking.pickup.lat;
  const pickupLng = booking.pickup.lng;
  const locationLat = location?.lat ?? null;
  const locationLng = location?.lng ?? null;
  const locationHeading = location?.heading ?? null;
  const locationUpdatedAt = location?.updated_at ?? null;

  const destination = useMemo<LatLng | null>(
    () =>
      destinationLat !== null &&
      destinationLng !== null &&
      Number.isFinite(destinationLat) &&
      Number.isFinite(destinationLng)
        ? { lat: destinationLat, lng: destinationLng }
        : null,
    [destinationLat, destinationLng]
  );
  const pickup = useMemo<LatLng>(() => ({ lat: pickupLat, lng: pickupLng }), [pickupLat, pickupLng]);
  const ambulance = useMemo<LatLng | null>(
    () => (locationLat !== null && locationLng !== null ? { lat: locationLat, lng: locationLng } : null),
    [locationLat, locationLng]
  );
  const showAmbulance = isLiveStatus;
  const fitTo = useMemo<LatLng[]>(
    () => [
      pickup,
      ...(destination ? [destination] : []),
      ...(showAmbulance && ambulance ? [ambulance] : [])
    ],
    [ambulance, destination, pickup, showAmbulance]
  );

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
        detail: locationUpdatedAt ? `Updated ${formatDate(locationUpdatedAt)}` : undefined,
        variant: 'ambulance',
        heading: locationHeading
      });
    }

    return values;
  }, [ambulance, booking.destination.address, booking.destination.name, booking.pickup.address, destination, locationHeading, locationUpdatedAt, pickup, showAmbulance]);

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
      return etaMinutes(haversineKm(ambulance, destination), location?.speed);
    }

    if (ambulance && status !== 'arrived') {
      return etaMinutes(haversineKm(ambulance, pickup), location?.speed);
    }

    return etaMinutes(booking.distance_km);
  }, [ambulance, booking.distance_km, destination, location?.speed, pickup, status]);

  const canCancel = status === 'pending_payment' || status === 'searching';
  const refundState =
    status === 'no_ambulance_found' ||
    booking.payment?.status === 'refunded' ||
    booking.payment?.status === 'partially_refunded';

  const shareTracking = useCallback(async () => {
    const url = window.location.href;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: 'SERVICEASY ambulance tracking', url });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }

    try {
      const clipboard = globalThis.navigator?.clipboard;
      if (clipboard) {
        await clipboard.writeText(url);
        if (mountedRef.current) setNotice('Tracking link copied.');
      } else if (mountedRef.current) {
        setNotice(url);
      }
    } catch {
      if (mountedRef.current) setNotice(url);
    }
  }, []);

  const cancelBooking = useCallback(async () => {
    if (!window.confirm('Cancel this booking?')) return;

    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('cancel_booking_by_token', {
        p_token: booking.tracking_token,
        p_reason: 'Cancelled by customer'
      });
      if (!mountedRef.current) return;
      const parsed = cancelResultSchema.safeParse(data);

      if (error || !parsed.success || !parsed.data.ok) {
        setNotice(parsed.success ? parsed.data.message || 'Could not cancel this booking.' : 'Could not cancel this booking.');
        return;
      }

      setStatus('cancelled');
      setTimestamps((current) => ({ ...current, cancelled_at: new Date().toISOString() }));
      setNotice(
        parsed.data.refund_flagged
          ? 'Booking cancelled. Your refund will be processed.'
          : 'Booking cancelled.'
      );
      router.refresh();
    } catch {
      if (mountedRef.current) setNotice('Could not cancel this booking.');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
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
              fitTo={fitTo}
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

      {(booking.vendor || booking.ambulance) && isLiveStatus && (
        <Card>
          <CardHeader>
            <CardTitle>Your ambulance</CardTitle>
            <CardDescription>Live location updates as the ambulance moves.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-navy-100 text-sm font-bold text-navy">
                {(booking.vendor?.business_name || booking.ambulance?.vehicle_number || 'A')
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div>
                <p className="font-semibold">
                  {booking.vendor?.business_name ?? 'Ambulance service'}
                </p>
                <p className="text-xs text-navy-400">
                  {booking.category.name}
                  {booking.ambulance
                    ? ` · ${booking.ambulance.vehicle_number}${
                        booking.ambulance.model ? ` (${booking.ambulance.model})` : ''
                      }`
                    : ''}
                </p>
                {booking.ambulance?.driver_name ? (
                  <p className="mt-1 text-xs text-navy-400">
                    Driver: {booking.ambulance.driver_name}
                  </p>
                ) : null}
                {location && (
                  <p className="mt-1 text-xs text-navy-400">
                    Located {formatDate(location.updated_at)}
                  </p>
                )}
              </div>
            </div>
            {booking.ambulance?.driver_phone && (
              <Button asChild variant="emergency" size="sm">
                <a href={`tel:${booking.ambulance.driver_phone.replace(/[^\d+]/g, '')}`}>
                  <PhoneCall className="h-4 w-4" />
                  Call driver
                </a>
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Booking details</CardTitle>
          <CardDescription>Shared securely with your assigned ambulance crew.</CardDescription>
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
              : 'Cancellation after dispatch is handled by support so the ambulance can be reassigned.'}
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
