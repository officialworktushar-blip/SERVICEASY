'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import {
  Ambulance,
  ArrowRight,
  CheckCircle2,
  Clock3,
  MapPin,
  Navigation2,
  PhoneCall,
  RefreshCw,
  UserRound
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { MapView, type MapMarker } from '@/src/components/map/map-view';
import type { LatLng } from '@/src/lib/maps/types';
import {
  changeAssignedAmbulanceAction,
  updateVendorTripStatusAction,
  type TripActionResult
} from '@/app/vendor/_actions/trips';
import { useLocationSharing } from '@/src/hooks/useLocationSharing';
import { createClient } from '@/lib/supabase/client';
import { cn, distanceLabel, formatCurrency, titleCase } from '@/lib/utils';

type BookingInfo = {
  id: string;
  status: string;
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  destinationText: string | null;
  destinationLat: number | null;
  destinationLng: number | null;
  distanceKm: number;
  estimatedFare: number;
  bookingFee: number;
  categoryName: string;
  hospitalName: string | null;
};

type AmbulanceInfo = {
  id: string;
  vehicleNumber: string;
  model: string | null;
  driverName: string | null;
  driverPhone: string | null;
  availability: string;
};

type LiveLocation = {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updatedAt: string;
};

type AmbulanceOption = {
  id: string;
  vehicleNumber: string;
  model: string | null;
};

const NEXT_STATUS: Record<string, { status: string; label: string } | null> = {
  accepted: { status: 'on_the_way', label: 'On the way' },
  on_the_way: { status: 'arrived', label: 'Arrived at pickup' },
  arrived: { status: 'picked_up', label: 'Picked up' },
  picked_up: { status: 'completed', label: 'Completed' }
};

const ACTIVE_STATUSES = new Set([
  'accepted',
  'on_the_way',
  'arrived',
  'picked_up'
]);

function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function etaLabel(km: number, speedKmh: number | null): string {
  const speed = speedKmh && speedKmh > 5 ? speedKmh : 25;
  const minutes = Math.max(1, Math.round((km / speed) * 60));
  if (minutes < 60) return `~${minutes} min away`;
  const hours = Math.floor(minutes / 60);
  return `~${hours}h ${minutes % 60}m away`;
}

function actionMessage(result: TripActionResult): string {
  return result.message ?? 'Could not update the trip.';
}

export function VendorTripView({
  booking,
  ambulance,
  liveLocation: initialLocation,
  eligibleAmbulances,
  ambulanceId
}: {
  booking: BookingInfo;
  ambulance: AmbulanceInfo | null;
  liveLocation: LiveLocation | null;
  eligibleAmbulances: AmbulanceOption[];
  ambulanceId: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [status, setStatus] = useState(booking.status);
  const [location, setLocation] = useState<LiveLocation | null>(initialLocation);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [changeTarget, setChangeTarget] = useState('');
  const [pending, startTransition] = useTransition();

  const isActive = ACTIVE_STATUSES.has(status);

  const sharing = useLocationSharing({
    ambulanceId,
    activeTrip: isActive,
    enabled: shareEnabled
  });

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  // Poll the ambulance's live position while the trip is active.
  useEffect(() => {
    if (!ambulanceId || !isActive) return;

    let cancelled = false;

    const poll = async () => {
      const { data, error } = await supabase
        .from('ambulance_locations')
        .select('lat, lng, heading, speed, updated_at')
        .eq('ambulance_id', ambulanceId)
        .maybeSingle();

      if (cancelled) return;
      if (error) {
        console.error('[vendor/trip] live location poll failed', {
          step: 'ambulance_locations.select.poll',
          bookingId: booking.id,
          ambulanceId,
          message: error.message,
          code: error.code
        });
        return;
      }
      if (data) {
        setLocation({
          lat: data.lat,
          lng: data.lng,
          heading: data.heading,
          speed: data.speed,
          updatedAt: data.updated_at
        });
      }
    };

    const interval = window.setInterval(() => void poll(), 10000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [ambulanceId, booking.id, isActive, supabase]);

  const markers = useMemo<MapMarker[]>(() => {
    const items: MapMarker[] = [
      {
        id: 'pickup',
        position: { lat: booking.pickupLat, lng: booking.pickupLng },
        label: 'Pickup',
        variant: 'pickup'
      }
    ];

    if (
      (booking.destinationLat !== null && booking.destinationLng !== null) ||
      booking.hospitalName
    ) {
      const destLat = booking.destinationLat ?? booking.pickupLat;
      const destLng = booking.destinationLng ?? booking.pickupLng;
      items.push({
        id: 'destination',
        position: { lat: destLat, lng: destLng },
        label: booking.hospitalName ?? 'Destination',
        variant: 'hospital'
      });
    }

    if (location) {
      items.push({
        id: 'ambulance',
        position: { lat: location.lat, lng: location.lng },
        label: ambulance?.vehicleNumber ?? 'Ambulance',
        variant: 'ambulance',
        heading: location.heading
      });
    }

    return items;
  }, [ambulance?.vehicleNumber, booking, location]);

  const fitTo = useMemo<LatLng[]>(
    () => markers.map((marker) => marker.position),
    [markers]
  );

  const center = useMemo<LatLng>(() => {
    if (location) return { lat: location.lat, lng: location.lng };
    return { lat: booking.pickupLat, lng: booking.pickupLng };
  }, [booking.pickupLat, booking.pickupLng, location]);

  const target =
    status === 'picked_up' || status === 'completed'
      ? booking.destinationLat !== null && booking.destinationLng !== null
        ? { lat: booking.destinationLat, lng: booking.destinationLng }
        : { lat: booking.pickupLat, lng: booking.pickupLng }
      : { lat: booking.pickupLat, lng: booking.pickupLng };

  const navigationUrl = `https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}`;

  const eta = useMemo(() => {
    if (!location || !isActive) return null;
    const km = haversineKm(
      { lat: location.lat, lng: location.lng },
      { lat: booking.pickupLat, lng: booking.pickupLng }
    );
    return etaLabel(km, location.speed);
  }, [booking.pickupLat, booking.pickupLng, isActive, location]);

  const next = NEXT_STATUS[status] ?? null;

  const runStatus = useCallback(
    (nextStatus: string) => {
      startTransition(async () => {
        try {
          const result = await updateVendorTripStatusAction({
            bookingId: booking.id,
            status: nextStatus
          });
          if (!result.ok) {
            setNotice(actionMessage(result));
            return;
          }
          setStatus(result.status ?? nextStatus);
          setNotice(result.message ?? 'Trip updated.');
        } catch {
          setNotice('Could not update the trip.');
        }
      });
    },
    [booking.id]
  );

  const runChangeAmbulance = useCallback(() => {
    if (!changeTarget) return;
    startTransition(async () => {
      try {
        const result = await changeAssignedAmbulanceAction({
          bookingId: booking.id,
          ambulanceId: changeTarget
        });
        if (!result.ok) {
          setNotice(actionMessage(result));
          return;
        }
        setNotice(result.message ?? 'Ambulance updated.');
        setChangeTarget('');
      } catch {
        setNotice('Could not change the ambulance.');
      }
    });
  }, [booking.id, changeTarget]);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-emergency" />
              Live map
            </CardTitle>
            <CardDescription>
              {eta ? `${eta} · ` : ''}
              {location
                ? `Ambulance last seen ${new Date(location.updatedAt).toLocaleTimeString()}`
                : 'No live position yet — the ambulance has not shared its location.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MapView
              center={center}
              zoom={14}
              markers={markers}
              fitTo={fitTo.length > 0 ? fitTo : undefined}
              className="h-96"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trip details</CardTitle>
            <CardDescription>{booking.categoryName}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{booking.customerName}</p>
                <p className="text-navy-400">{booking.customerPhone}</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <a href={`tel:${booking.customerPhone}`}>
                  <PhoneCall className="h-4 w-4" /> Call
                </a>
              </Button>
            </div>
            <p>
              <span className="text-navy-400">Pickup:</span> {booking.pickupAddress}
            </p>
            <p>
              <span className="text-navy-400">Destination:</span>{' '}
              {booking.hospitalName ?? booking.destinationText ?? 'Not provided'}
            </p>
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface p-3">
              <span>Est. fare {formatCurrency(booking.estimatedFare)}</span>
              <span className="text-navy-400">·</span>
              <span>Distance {distanceLabel(booking.distanceKm)}</span>
              <span className="text-navy-400">·</span>
              <Badge variant={status === 'completed' ? 'success' : 'warning'}>
                {titleCase(status)}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-5">
        {notice ? (
          <Alert role="status" aria-live="polite">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Ambulance className="h-5 w-5 text-navy-400" />
              Assigned ambulance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {ambulance ? (
              <>
                <div>
                  <p className="font-semibold">{ambulance.vehicleNumber}</p>
                  <p className="text-navy-400">
                    {ambulance.model ?? 'Ambulance'} · {titleCase(ambulance.availability)}
                  </p>
                </div>
                {ambulance.driverName ? (
                  <div className="rounded-lg border border-navy-100 p-3">
                    <p className="flex items-center gap-2 font-medium">
                      <UserRound className="h-4 w-4 text-navy-400" />
                      {ambulance.driverName}
                    </p>
                    {ambulance.driverPhone ? (
                      <a
                        href={`tel:${ambulance.driverPhone}`}
                        className="mt-1 inline-flex items-center gap-1 text-emergency"
                      >
                        <PhoneCall className="h-3.5 w-3.5" /> {ambulance.driverPhone}
                      </a>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-navy-400">No driver assigned to this ambulance.</p>
                )}
              </>
            ) : (
              <p className="text-navy-400">No ambulance assigned yet.</p>
            )}

            {status === 'accepted' && ambulanceId && eligibleAmbulances.length > 0 ? (
              <div className="space-y-2 border-t border-navy-100 pt-3">
                <label
                  htmlFor="change-ambulance"
                  className="text-xs font-semibold text-navy-500"
                >
                  Change ambulance
                </label>
                <div className="flex gap-2">
                  <Select value={changeTarget} onValueChange={setChangeTarget}>
                    <SelectTrigger id="change-ambulance" aria-label="Change ambulance">
                      <SelectValue placeholder="Select ambulance" />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleAmbulances.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.vehicleNumber}
                          {item.model ? ` · ${item.model}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending || !changeTarget}
                    onClick={runChangeAmbulance}
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Navigation2 className="h-5 w-5 text-navy-400" />
              Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {next ? (
              <Button
                type="button"
                variant={next.status === 'completed' ? 'default' : 'emergency'}
                className="w-full"
                disabled={pending}
                onClick={() => runStatus(next.status)}
              >
                {next.status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                {pending ? 'Updating…' : next.label}
              </Button>
            ) : (
              <p className="flex items-center gap-2 text-sm text-navy-400">
                <Clock3 className="h-4 w-4" />
                {status === 'completed'
                  ? 'This trip is complete.'
                  : status === 'cancelled'
                    ? 'This trip was cancelled.'
                    : 'Waiting for dispatch.'}
              </p>
            )}

            <Button asChild variant="outline" className="w-full">
              <a href={navigationUrl} target="_blank" rel="noreferrer">
                <Navigation2 className="h-4 w-4" />
                Navigate in Google Maps
              </a>
            </Button>
          </CardContent>
        </Card>

        {ambulanceId ? (
          <Card>
            <CardHeader>
              <CardTitle>Location sharing</CardTitle>
              <CardDescription>
                Share this phone&apos;s GPS as the ambulance position so the customer can track
                the trip.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label
                htmlFor="share-location"
                className="flex items-center justify-between gap-3 text-sm font-medium"
              >
                Share live location from this phone
                <Switch
                  id="share-location"
                  checked={shareEnabled}
                  onCheckedChange={setShareEnabled}
                />
              </label>
              {shareEnabled ? (
                <div className="space-y-1 text-xs text-navy-400">
                  <p>
                    {sharing.active
                      ? sharing.issue === 'none'
                        ? 'Sharing location updates.'
                        : sharing.message
                      : 'Starting location sharing…'}
                  </p>
                  {sharing.lastSuccessAt ? (
                    <p>Last update {new Date(sharing.lastSuccessAt).toLocaleTimeString()}</p>
                  ) : null}
                  {sharing.issue !== 'none' && sharing.message ? (
                    <Button type="button" variant="ghost" size="sm" onClick={sharing.retry}>
                      Retry
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <p className={cn('text-xs', !shareEnabled && 'text-navy-300')}>
                {sharing.message ?? 'Location sharing is off.'}
              </p>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
