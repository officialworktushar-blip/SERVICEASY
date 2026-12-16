'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Check, ExternalLink, MapPin, Navigation, Phone } from 'lucide-react';
import { StatusBadge } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MapView, type MapMarker } from '@/src/components/map';
import { bookingStatusValues } from '@/lib/enums';
import type { BookingStatus } from '@/lib/supabase/types';
import { cn, distanceLabel, formatCurrency, formatDateTime, titleCase } from '@/lib/utils';
import { useLocationSharing } from '@/src/hooks/useLocationSharing';

export type ResponderTrip = {
  id: string;
  status: BookingStatus;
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
  createdAt: string;
  acceptedAt: string | null;
  onTheWayAt: string | null;
  arrivedAt: string | null;
  pickedUpAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
};

const stages: { key: BookingStatus; label: string }[] = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'on_the_way', label: 'On the way' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'picked_up', label: 'Picked up' },
  { key: 'completed', label: 'Completed' }
];

const nextStatus: Partial<Record<BookingStatus, { status: string; label: string }>> = {
  accepted: { status: 'on_the_way', label: 'Start trip' },
  on_the_way: { status: 'arrived', label: 'Mark arrived' },
  arrived: { status: 'picked_up', label: 'Mark picked up' },
  picked_up: { status: 'completed', label: 'Complete trip' }
};

const tripStatusResultSchema = z.object({
  error: z.string().optional(),
  status: z.enum(bookingStatusValues).optional()
});

export function TripView({
  trip,
  ambulanceId = null
}: {
  trip: ResponderTrip;
  ambulanceId?: string | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<BookingStatus>(trip.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const tripActive = ['accepted', 'on_the_way', 'arrived', 'picked_up'].includes(status);
  const location = useLocationSharing({
    ambulanceId,
    activeTrip: tripActive,
    enabled: Boolean(ambulanceId) && tripActive
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stageIndex = stages.findIndex((stage) => stage.key === status);
  const pickup = { lat: trip.pickupLat, lng: trip.pickupLng };
  const destinationLat = trip.destinationLat ?? null;
  const destinationLng = trip.destinationLng ?? null;
  const destination =
    destinationLat !== null &&
    destinationLng !== null &&
    Number.isFinite(destinationLat) &&
    Number.isFinite(destinationLng)
      ? { lat: destinationLat, lng: destinationLng }
      : null;

  const directionsUrl = destination
    ? `https://www.google.com/maps/dir/?api=1&origin=${pickup.lat},${pickup.lng}&destination=${destination.lat},${destination.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${pickup.lat},${pickup.lng}`;

  async function updateTrip(newStatus: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/responder/trips/${trip.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const raw: unknown = await response.json().catch(() => ({}));
      const parsed = tripStatusResultSchema.safeParse(raw);
      if (!mountedRef.current) return;

      if (!response.ok || !parsed.success || !parsed.data.status) {
        setError(parsed.success ? parsed.data.error || 'Could not update the trip.' : 'Could not update the trip.');
        return;
      }

      setStatus(parsed.data.status);
      router.refresh();
    } catch {
      if (mountedRef.current) setError('Could not update the trip.');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  const timeline = [
    { label: 'Booking created', value: trip.createdAt },
    { label: 'Accepted', value: trip.acceptedAt },
    { label: 'On the way', value: trip.onTheWayAt },
    { label: 'Arrived at pickup', value: trip.arrivedAt },
    { label: 'Patient picked up', value: trip.pickedUpAt },
    { label: 'Completed', value: trip.completedAt },
    { label: 'Cancelled', value: trip.cancelledAt }
  ].filter((item) => item.value);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Active trip</h1>
          <p className="mt-1 text-sm text-navy-400">Trip ID {trip.id.slice(0, 8).toUpperCase()}</p>
        </div>
        <StatusBadge status={status} />
      </div>

      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {location.message && location.issue !== 'none' && (
        <Alert variant={location.issue === 'permission' || location.issue === 'stalled' ? 'emergency' : 'default'}>
          <AlertDescription>{location.message}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
        <div className="flex flex-wrap gap-2">
          {stages.map((stage, index) => (
            <Badge
              key={stage.key}
              variant={index <= stageIndex ? 'success' : 'secondary'}
              className={cn(index === stageIndex && 'ring-2 ring-emerald-300')}
            >
              <span className="mr-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/40 text-[10px]">
                {index < stageIndex ? <Check className="h-3 w-3" /> : index + 1}
              </span>
              {stage.label}
            </Badge>
          ))}
        </div>

        {nextStatus[status] && (
          <Button
            type="button"
            className="mt-5 w-full"
            variant="emergency"
            disabled={busy}
            onClick={() => void updateTrip(nextStatus[status]?.status ?? '')}
          >
            <Check className="h-4 w-4" />
            {nextStatus[status]?.label}
          </Button>
        )}

        {['accepted', 'on_the_way', 'arrived', 'picked_up'].includes(status) && (
          <Button
            type="button"
            className="mt-2 w-full"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Cancel this trip?')) void updateTrip('cancelled');
            }}
          >
            Cancel trip
          </Button>
        )}
      </div>

      <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emergency" />
            <div>
              <p className="text-xs text-navy-400">Pickup</p>
              <p className="font-semibold">{trip.pickupAddress}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Navigation className="mt-0.5 h-5 w-5 shrink-0 text-emergency" />
            <div>
              <p className="text-xs text-navy-400">Destination</p>
              <p className="font-semibold">{trip.destinationText || 'Destination on file'}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface p-3 text-sm">
            <div>
              <p className="text-xs text-navy-400">Distance</p>
              <p className="font-semibold">{distanceLabel(trip.distanceKm)}</p>
            </div>
            <div>
              <p className="text-xs text-navy-400">Estimated fare</p>
              <p className="font-semibold">{formatCurrency(trip.estimatedFare)}</p>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button asChild variant="outline">
              <a href={`tel:${trip.customerPhone}`}>
                <Phone className="h-4 w-4" />
                Call {trip.customerName}
              </a>
            </Button>
            <Button asChild variant="default">
              <a href={directionsUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Directions
              </a>
            </Button>
          </div>
        </div>
      </div>

      <MapView
        center={pickup}
        markers={[
          {
            id: 'pickup',
            position: pickup,
            label: 'Pickup',
            detail: trip.pickupAddress,
            variant: 'pickup'
          },
          ...(destination
            ? ([
                {
                  id: 'destination',
                  position: destination,
                  label: 'Destination',
                  detail: trip.destinationText || 'Destination',
                  variant: 'hospital'
                }
              ] satisfies MapMarker[])
            : [])
        ]}
        fitTo={destination ? [pickup, destination] : [pickup]}
        className="h-72"
      />

      <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
        <h2 className="text-lg font-bold">Timeline</h2>
        <div className="mt-4 space-y-4">
          {timeline.length === 0 ? (
            <p className="text-sm text-navy-400">No trip events yet.</p>
          ) : (
            timeline.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-navy-500">{item.label}</span>
                <span className="font-semibold">{formatDateTime(item.value)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {status === 'no_ambulance_found' && (
        <Alert variant="emergency">
          <AlertDescription>{titleCase(status)}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
