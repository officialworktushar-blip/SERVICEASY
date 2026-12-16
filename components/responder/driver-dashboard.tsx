'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clock3,
  LocateFixed,
  MapPin,
  Navigation2,
  Power,
  RefreshCw
} from 'lucide-react';
import { setDriverAvailabilityAction } from '@/app/vendor/_actions/trips';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { BookingStatus, ResponderStatus } from '@/lib/supabase/types';
import { formatCurrency } from '@/lib/utils';
import { useLocationSharing } from '@/src/hooks/useLocationSharing';

export type DriverActiveTrip = {
  id: string;
  status: BookingStatus;
  customerName: string;
  pickupAddress: string;
  destinationText: string | null;
  estimatedFare: number;
};

const activeStatuses: BookingStatus[] = ['accepted', 'on_the_way', 'arrived', 'picked_up'];

export function DriverDashboard({
  ambulanceId,
  vehicleNumber,
  model,
  availability,
  isActive,
  verificationStatus,
  categoryName,
  userLabel,
  todayTrips,
  todayEarnings,
  activeTrip
}: {
  ambulanceId: string;
  vehicleNumber: string;
  model: string | null;
  availability: ResponderStatus;
  isActive: boolean;
  verificationStatus: string;
  categoryName: string | null;
  userLabel: string;
  todayTrips: number;
  todayEarnings: number;
  activeTrip: DriverActiveTrip | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<ResponderStatus>(availability);
  const [shareOn, setShareOn] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setStatus(availability);
  }, [availability]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const tripActive = activeTrip ? activeStatuses.includes(activeTrip.status) : false;
  const sharing = useLocationSharing({
    ambulanceId,
    activeTrip: tripActive,
    enabled: shareOn && status !== 'offline' && isActive && verificationStatus === 'approved'
  });

  const toggleAvailability = useCallback(() => {
    const next: 'available' | 'offline' = status === 'available' ? 'offline' : 'available';
    startTransition(async () => {
      const result = await setDriverAvailabilityAction({ ambulanceId, availability: next });
      if (!mountedRef.current) return;
      if (!result.ok) {
        setNotice(result.message || 'Could not update availability.');
        return;
      }
      setStatus(next);
      setNotice(null);
      router.refresh();
    });
  }, [ambulanceId, router, status]);

  const statusLabel =
    status === 'available' ? 'Online' : status === 'busy' ? 'On a trip' : 'Offline';

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Welcome, ${userLabel}`}
        description={`${vehicleNumber}${model ? ` · ${model}` : ''}${categoryName ? ` · ${categoryName}` : ''}`}
        action={
          <Badge variant={status === 'available' ? 'success' : status === 'busy' ? 'emergency' : 'secondary'}>
            {statusLabel}
          </Badge>
        }
      />

      {notice && (
        <Alert variant="emergency" role="status" aria-live="polite">
          <AlertTitle>Update</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {sharing.message && sharing.issue !== 'none' && (
        <Alert
          variant={sharing.issue === 'permission' || sharing.issue === 'stalled' ? 'emergency' : 'default'}
        >
          <LocateFixed className="h-4 w-4" />
          <AlertTitle>Location sharing</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{sharing.message}</span>
            {sharing.issue !== 'stalled' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                onClick={sharing.retry}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold">Ambulance availability</h2>
            <p className="mt-1 text-sm text-navy-400">
              {status === 'available'
                ? 'Your ambulance can be offered new trips.'
                : 'Go online to receive trip offers for this ambulance.'}
            </p>
          </div>
          <Button
            type="button"
            onClick={toggleAvailability}
            disabled={pending || status === 'busy' || !isActive || verificationStatus !== 'approved'}
            variant={status === 'available' ? 'outline' : 'emergency'}
          >
            <Power className="h-4 w-4" />
            {status === 'available' ? 'Go offline' : 'Go online'}
          </Button>
        </div>
        {(!isActive || verificationStatus !== 'approved') && (
          <p className="mt-3 text-xs text-navy-400">
            This ambulance is not approved for dispatch yet. Your vendor or the admin team will
            activate it after verification.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold">Share live location</h2>
            <p className="mt-1 text-sm text-navy-400">
              {shareOn
                ? 'Customers and your vendor can see this ambulance moving on the map.'
                : 'Location sharing is off for this device.'}
            </p>
          </div>
          <Button
            type="button"
            variant={shareOn ? 'outline' : 'default'}
            onClick={() => setShareOn((value) => !value)}
          >
            <LocateFixed className="h-4 w-4" />
            {shareOn ? 'Stop sharing' : 'Start sharing'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-sm text-navy-400">Trips today</p>
            <Clock3 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{todayTrips}</p>
        </div>
        <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-sm text-navy-400">Earnings today</p>
            <Navigation2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{formatCurrency(todayEarnings)}</p>
        </div>
      </div>

      {activeTrip && (
        <div className="rounded-lg border border-emergency-200 bg-emergency-50 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Badge variant="emergency">Active trip</Badge>
              <p className="flex items-start gap-2 text-sm font-semibold">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                {activeTrip.pickupAddress}
              </p>
              <p className="flex items-start gap-2 text-sm text-emergency-800">
                <Navigation2 className="mt-0.5 h-4 w-4 shrink-0" />
                {activeTrip.destinationText || 'Destination on file'}
              </p>
            </div>
            <Button asChild variant="emergency">
              <Link href={`/responder/trip/${activeTrip.id}`}>
                Open trip
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      )}

      {status === 'available' && !activeTrip && (
        <div className="flex items-center gap-2 rounded-lg border border-navy-100 bg-white p-4 text-sm text-navy-500">
          <Clock3 className="h-4 w-4" />
          Waiting for trip offers. Keep this page open and location sharing on.
        </div>
      )}
    </div>
  );
}
