'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import {
  CheckCircle2,
  Clock3,
  LocateFixed,
  MapPin,
  Navigation2,
  PhoneCall,
  Power,
  Wallet
} from 'lucide-react';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import type { ResponderStatus } from '@/lib/supabase/types';
import { cn, distanceLabel, formatCurrency } from '@/lib/utils';

type ActiveTrip = {
  id: string;
  status: string;
  customerName: string;
  pickupAddress: string;
  destinationText: string | null;
  estimatedFare: number;
  acceptedAt: string | null;
};

type IncomingRequest = {
  id: string;
  bookingId: string;
  customerName: string;
  pickupAddress: string;
  destinationText: string | null;
  distanceKm: number;
  estimatedFare: number;
  sentAt: string;
  expiresAt: string;
};

type GeofencePermission = 'granted' | 'prompt' | 'denied' | 'unsupported';

const incomingRowSchema = z.object({
  id: z.string().uuid(),
  booking_id: z.string().uuid(),
  responder_id: z.string().uuid(),
  status: z.enum(['sent', 'accepted', 'rejected', 'expired', 'cancelled']),
  distance_km: z.coerce.number().nonnegative(),
  sent_at: z.string(),
  expires_at: z.string().nullable()
});

const requestStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['sent', 'accepted', 'rejected', 'expired', 'cancelled'])
});

const responderStatusSchema = z.object({
  status: z.enum(['offline', 'available', 'busy'])
});

const bookingPreviewSchema = z.object({
  customer_name: z.string(),
  pickup_address: z.string(),
  destination_text: z.string().nullable(),
  estimated_fare: z.coerce.number().nonnegative()
});

const requestResultSchema = z.object({
  error: z.string().optional(),
  redirectTo: z.string().optional(),
  status: z.string().optional()
});

function isAudioContextClass(value: unknown): value is typeof AudioContext {
  return typeof value === 'function';
}

function getWebkitAudioContext(value: object): typeof AudioContext | null {
  if (!('webkitAudioContext' in value)) return null;
  const candidate: unknown = value.webkitAudioContext;
  return isAudioContextClass(candidate) ? candidate : null;
}

function playAlert(): number | null {
  let closeTimer: number | null = null;

  try {
    const AudioContextClass = window.AudioContext ?? getWebkitAudioContext(window);

    if (AudioContextClass) {
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, context.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(1320, context.currentTime + 0.25);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.35, context.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.8);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.85);
      closeTimer = window.setTimeout(() => void context.close().catch(() => undefined), 1000);
    }
  } catch {
    console.error('[responder] alert sound failed');
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([250, 120, 250, 120, 400]);
  }
  return closeTimer;
}

export function ResponderDashboard({
  responderId,
  initialStatus,
  vehicleNumber,
  userLabel,
  todayTrips,
  todayEarnings,
  activeTrip
}: {
  responderId: string;
  initialStatus: ResponderStatus;
  vehicleNumber: string;
  userLabel: string;
  todayTrips: number;
  todayEarnings: number;
  activeTrip: ActiveTrip | null;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [status, setStatus] = useState<ResponderStatus>(initialStatus);
  const [permission, setPermission] = useState<GeofencePermission>('unsupported');
  const [incoming, setIncoming] = useState<IncomingRequest | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const alertTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!('permissions' in navigator)) {
      setPermission('unsupported');
      return;
    }

    let active = true;
    let permissionStatus: PermissionStatus | null = null;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((result) => {
        if (!active) return;
        permissionStatus = result;
        setPermission(result.state);
        result.onchange = () => {
          if (active) setPermission(result.state);
        };
      })
      .catch(() => {
        if (active) setPermission('unsupported');
      });

    return () => {
      active = false;
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (status !== 'available') return;

    let active = true;
    const channel = supabase
      .channel(`responder-requests-${responderId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'booking_requests',
          filter: `responder_id=eq.${responderId}`
        },
        async (payload) => {
          const row = incomingRowSchema.safeParse(payload.new);
          if (!row.success || row.data.status !== 'sent' || !row.data.expires_at) return;

          try {
            const { data: booking, error } = await supabase
              .from('bookings')
              .select('customer_name, pickup_address, destination_text, estimated_fare')
              .eq('id', row.data.booking_id)
              .maybeSingle();

            if (!active) return;
            if (error || !booking) return;

            const preview = bookingPreviewSchema.safeParse(booking);
            if (!preview.success) return;

            setIncoming({
              id: row.data.id,
              bookingId: row.data.booking_id,
              customerName: preview.data.customer_name,
              pickupAddress: preview.data.pickup_address,
              destinationText: preview.data.destination_text,
              distanceKm: row.data.distance_km,
              estimatedFare: preview.data.estimated_fare,
              sentAt: row.data.sent_at,
              expiresAt: row.data.expires_at
            });
            if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
            alertTimerRef.current = playAlert();
          } catch {
            return;
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'booking_requests',
          filter: `responder_id=eq.${responderId}`
        },
        (payload) => {
          const row = requestStatusSchema.safeParse(payload.new);
          if (!row.success || row.data.status === 'sent') return;

          setIncoming((current) => {
            if (!current || current.id !== row.data.id) return current;
            setNotice(
              row.data.status === 'accepted' || row.data.status === 'cancelled'
                ? 'Another ambulance accepted'
                : 'Request expired.'
            );
            return null;
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [responderId, status, supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`responder-status-${responderId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'responders',
          filter: `id=eq.${responderId}`
        },
        (payload) => {
          const row = responderStatusSchema.safeParse(payload.new);
          if (row.success) setStatus(row.data.status);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [responderId, supabase]);

  const toggleOnline = useCallback(async () => {
    if (activeTrip) {
      setNotice('Finish your active trip before changing availability.');
      return;
    }

    const next: ResponderStatus = status === 'available' ? 'offline' : 'available';
    setBusy(true);
    try {
      const { error } = await supabase
        .from('responders')
        .update({ status: next, last_seen_at: new Date().toISOString() })
        .eq('id', responderId);
      if (!mountedRef.current) return;

      if (error) {
        setNotice('Could not update your availability. Please try again.');
      } else {
        setStatus(next);
        setNotice(null);
        router.refresh();
      }
    } catch {
      if (mountedRef.current) setNotice('Could not update your availability. Please try again.');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [activeTrip, responderId, router, status, supabase]);

  const respond = useCallback(
    async (action: 'accept' | 'reject') => {
      if (!incoming) return;

      setBusy(true);
      try {
        const response = await fetch(`/api/responder/requests/${incoming.id}/${action}`, {
          method: 'POST'
        });
        const raw: unknown = await response.json().catch(() => ({}));
        const parsed = requestResultSchema.safeParse(raw);
        const result: z.infer<typeof requestResultSchema> = parsed.success ? parsed.data : {};
        if (!mountedRef.current) return;

        if (!response.ok) {
          const requestTaken =
            result.status === 'accepted' ||
            result.status === 'cancelled' ||
            result.status === 'already_taken';
          if (requestTaken) setIncoming(null);
          setNotice(result.error || 'Could not update this request.');
          return;
        }

        setIncoming(null);
        if (action === 'accept') {
          router.push(result.redirectTo || `/responder/trip/${incoming.bookingId}`);
          router.refresh();
        }
      } catch {
        if (mountedRef.current) setNotice('Could not update this request.');
      } finally {
        if (mountedRef.current) setBusy(false);
      }
    },
    [incoming, router]
  );

  const remainingMs = incoming ? Math.max(0, Date.parse(incoming.expiresAt) - now) : 0;
  const totalMs = incoming
    ? Math.max(1, Date.parse(incoming.expiresAt) - Date.parse(incoming.sentAt))
    : 1;
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  const permissionMessage =
    permission === 'denied'
      ? 'Location access is blocked. Enable it in browser settings to receive dispatch requests.'
      : permission === 'granted'
        ? 'Location sharing is active while you are online.'
        : permission === 'unsupported'
          ? 'This browser does not report location permission status.'
          : 'Allow location access to receive nearby dispatch requests.';

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Welcome, ${userLabel}`}
        description={`Vehicle ${vehicleNumber}`}
        action={
          <Badge variant={status === 'available' ? 'success' : status === 'busy' ? 'emergency' : 'secondary'}>
            {status === 'available' ? 'Online' : status === 'busy' ? 'On a trip' : 'Offline'}
          </Badge>
        }
      />

      {notice && (
        <Alert variant="emergency" role="status" aria-live="polite">
          <AlertTitle>Update</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {status !== 'busy' && (
        <Alert variant={permission === 'granted' ? 'success' : 'default'}>
          <LocateFixed className="h-4 w-4" />
          <AlertTitle>Location</AlertTitle>
          <AlertDescription>{permissionMessage}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold">Availability</h2>
            <p className="mt-1 text-sm text-navy-400">
              {status === 'available'
                ? 'You can receive new dispatch requests.'
                : 'Turn on availability to receive requests.'}
            </p>
          </div>
          <Button
            type="button"
            onClick={toggleOnline}
            disabled={busy || status === 'busy'}
            variant={status === 'available' ? 'outline' : 'emergency'}
          >
            <Power className="h-4 w-4" />
            {status === 'available' ? 'Go offline' : 'Go online'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-sm text-navy-400">Trips today</p>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{todayTrips}</p>
        </div>
        <div className="rounded-lg border border-navy-100 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-sm text-navy-400">Earnings today</p>
            <Wallet className="h-5 w-5 text-emerald-600" />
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
              <Link href={`/responder/trip/${activeTrip.id}`}>Open trip</Link>
            </Button>
          </div>
        </div>
      )}

      {status === 'available' && !activeTrip && (
        <div className="flex items-center gap-2 rounded-lg border border-navy-100 bg-white p-4 text-sm text-navy-500">
          <Clock3 className="h-4 w-4" />
          Waiting for dispatch requests nearby. Keep location access enabled.
        </div>
      )}

      <Dialog
        open={Boolean(incoming)}
        onOpenChange={(open) => {
          if (!open) setIncoming(null);
        }}
      >
        <DialogContent className="[&>button]:hidden">
          {incoming && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <DialogTitle className="text-emergency">New ambulance request</DialogTitle>
                    <DialogDescription>
                      Respond now. This request expires automatically.
                    </DialogDescription>
                  </div>
                  <div className="relative h-24 w-24 shrink-0">
                    <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90">
                      <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-navy-100" />
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        strokeWidth="10"
                        strokeLinecap="round"
                        className={cn(
                          'transition-all duration-500',
                          remainingSeconds <= 10 ? 'stroke-emergency' : 'stroke-emerald-500'
                        )}
                        strokeDasharray={2 * Math.PI * 52}
                        strokeDashoffset={2 * Math.PI * 52 * (1 - progress / 100)}
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-xl font-bold">
                      {remainingSeconds}s
                    </span>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
                  <div>
                    <p className="text-xs text-navy-400">Pickup</p>
                    <p className="font-semibold">{incoming.pickupAddress}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Navigation2 className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
                  <div>
                    <p className="text-xs text-navy-400">Destination</p>
                    <p className="font-semibold">{incoming.destinationText || 'Destination on file'}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-surface p-3">
                  <span>Patient: {incoming.customerName}</span>
                  <span>{distanceLabel(incoming.distanceKm)}</span>
                  <span className="font-bold">{formatCurrency(incoming.estimatedFare)}</span>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void respond('reject')}
                >
                  Reject
                </Button>
                <Button
                  type="button"
                  variant="emergency"
                  disabled={busy || remainingMs <= 0}
                  onClick={() => void respond('accept')}
                >
                  <PhoneCall className="h-4 w-4" />
                  Accept
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

    </div>
  );
}
