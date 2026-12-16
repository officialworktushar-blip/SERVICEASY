'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Ambulance, Clock3, MapPin, Navigation2, PhoneCall, X } from 'lucide-react';
import {
  acceptBookingAction,
  rejectRequestAction
} from '@/app/vendor/_actions/trips';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { requestStatusValues } from '@/lib/enums';
import { createClient } from '@/lib/supabase/client';
import { cn, distanceLabel, formatCurrency } from '@/lib/utils';

type AmbulanceOption = {
  id: string;
  vehicleNumber: string;
  model: string | null;
  categoryId: string;
};

type VendorOffer = {
  requestId: string;
  bookingId: string;
  customerName: string;
  pickupAddress: string;
  destinationText: string | null;
  categoryId: string;
  categoryName: string;
  distanceKm: number;
  bookingFee: number;
  estimatedFare: number;
  sentAt: string;
  expiresAt: string;
  suggestedAmbulanceId: string | null;
  ambulances: AmbulanceOption[];
};

const requestInsertSchema = z.object({
  id: z.string().uuid(),
  booking_id: z.string().uuid(),
  vendor_id: z.string().uuid(),
  suggested_ambulance_id: z.string().uuid().nullable(),
  status: z.enum(requestStatusValues),
  distance_km: z.coerce.number().nonnegative(),
  sent_at: z.string(),
  expires_at: z.string().nullable()
});

const requestUpdateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(requestStatusValues)
});

const requestIdSchema = z.object({
  id: z.string().uuid()
});

const bookingPreviewSchema = z.object({
  id: z.string().uuid(),
  customer_name: z.string(),
  pickup_address: z.string(),
  destination_text: z.string().nullable(),
  estimated_fare: z.coerce.number().nonnegative(),
  booking_fee: z.coerce.number().nonnegative(),
  category_id: z.string().uuid(),
  status: z.string()
});

const ambulanceRowSchema = z.object({
  id: z.string().uuid(),
  vehicle_number: z.string(),
  model: z.string().nullable(),
  category_id: z.string().uuid(),
  availability: z.enum(['offline', 'available', 'busy']),
  is_active: z.boolean(),
  verification_status: z.enum(['pending', 'approved', 'rejected', 'suspended'])
});

const categorySchema = z.object({
  name: z.string()
});

const actionResultSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  bookingId: z.string().optional()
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
    console.error('[vendor] alert sound failed');
  }

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof navigator.vibrate === 'function') {
    navigator.vibrate([250, 120, 250, 120, 400]);
  }
  return closeTimer;
}

export function VendorRequestsListener({ vendorId }: { vendorId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [offer, setOffer] = useState<VendorOffer | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ambulanceId, setAmbulanceId] = useState('');
  const [now, setNow] = useState(Date.now());
  const [pending, startTransition] = useTransition();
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
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    let active = true;

    const channel = supabase
      .channel(`vendor-requests-${vendorId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'booking_requests',
          filter: `vendor_id=eq.${vendorId}`
        },
        async (payload) => {
          const row = requestInsertSchema.safeParse(payload.new);
          if (!row.success) return;
          if (row.data.status !== 'sent' || !row.data.expires_at) return;
          if (Date.parse(row.data.expires_at) <= Date.now()) return;

          try {
            const { data: booking, error: bookingError } = await supabase
              .from('bookings')
              .select(
                'id, customer_name, pickup_address, destination_text, estimated_fare, booking_fee, category_id, status'
              )
              .eq('id', row.data.booking_id)
              .maybeSingle();

            if (!active) return;
            if (bookingError || !booking) {
              console.error('[vendor/requests] failed to load booking preview', {
                step: 'bookings.select',
                vendorId,
                bookingId: row.data.booking_id,
                message: bookingError?.message,
                code: bookingError?.code
              });
              return;
            }

            const preview = bookingPreviewSchema.safeParse(booking);
            if (!preview.success || preview.data.status !== 'searching') return;

            const { data: categoryRow, error: categoryError } = await supabase
              .from('ambulance_categories')
              .select('name')
              .eq('id', preview.data.category_id)
              .maybeSingle();

            if (!active) return;
            if (categoryError) {
              console.error('[vendor/requests] failed to load category', {
                step: 'ambulance_categories.select',
                vendorId,
                categoryId: preview.data.category_id,
                message: categoryError.message,
                code: categoryError.code
              });
            }
            const categoryParsed = categorySchema.safeParse(categoryRow);

            const { data: fleetData, error: fleetError } = await supabase
              .from('ambulances')
              .select('id, vehicle_number, model, category_id, availability, is_active, verification_status')
              .eq('vendor_id', vendorId);

            if (!active) return;
            if (fleetError) {
              console.error('[vendor/requests] failed to load fleet for offer', {
                step: 'ambulances.select.offer',
                vendorId,
                message: fleetError.message,
                code: fleetError.code
              });
            }

            const fleet = (fleetData ?? [])
              .map((item) => {
                const parsedItem = ambulanceRowSchema.safeParse(item);
                if (!parsedItem.success) return null;
                const fleetRow = parsedItem.data;
                if (fleetRow.category_id !== preview.data.category_id) return null;
                if (
                  !fleetRow.is_active ||
                  fleetRow.verification_status !== 'approved' ||
                  fleetRow.availability !== 'available'
                ) {
                  return null;
                }
                return {
                  id: fleetRow.id,
                  vehicleNumber: fleetRow.vehicle_number,
                  model: fleetRow.model,
                  categoryId: fleetRow.category_id
                } satisfies AmbulanceOption;
              })
              .filter((item): item is AmbulanceOption => item !== null);

            const suggested =
              row.data.suggested_ambulance_id &&
              fleet.some((item) => item.id === row.data.suggested_ambulance_id)
                ? row.data.suggested_ambulance_id
                : fleet[0]?.id ?? '';

            setOffer({
              requestId: row.data.id,
              bookingId: row.data.booking_id,
              customerName: preview.data.customer_name,
              pickupAddress: preview.data.pickup_address,
              destinationText: preview.data.destination_text,
              categoryId: preview.data.category_id,
              categoryName: categoryParsed.success ? categoryParsed.data.name : 'Ambulance',
              distanceKm: row.data.distance_km,
              bookingFee: preview.data.booking_fee,
              estimatedFare: preview.data.estimated_fare,
              sentAt: row.data.sent_at,
              expiresAt: row.data.expires_at,
              suggestedAmbulanceId: row.data.suggested_ambulance_id,
              ambulances: fleet
            });
            setAmbulanceId(suggested);
            if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
            alertTimerRef.current = playAlert();
          } catch {
            console.error('[vendor/requests] failed to process offer', { vendorId });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'booking_requests',
          filter: `vendor_id=eq.${vendorId}`
        },
        (payload) => {
          const row = requestUpdateSchema.safeParse(payload.new);
          if (!row.success) return;

          setOffer((current) => {
            if (!current || current.requestId !== row.data.id) return current;
            if (row.data.status === 'sent') return current;

            if (row.data.status === 'accepted') {
              setNotice('This booking was accepted for your fleet.');
            } else if (row.data.status === 'expired') {
              setNotice('The booking offer expired before a response.');
            } else {
              setNotice('Another vendor accepted this booking.');
            }
            return null;
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'booking_requests',
          filter: `vendor_id=eq.${vendorId}`
        },
        (payload) => {
          const old = requestIdSchema.safeParse(payload.old);
          if (!old.success) return;
          setOffer((current) => (current && current.requestId === old.data.id ? null : current));
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, vendorId]);

  useEffect(() => {
    if (offer && Date.parse(offer.expiresAt) <= now) {
      setOffer(null);
      setNotice('The booking offer expired.');
    }
  }, [now, offer]);

  const respond = useCallback(
    (action: 'accept' | 'reject') => {
      if (!offer) return;

      startTransition(async () => {
        try {
          const raw =
            action === 'accept'
              ? await acceptBookingAction({ requestId: offer.requestId, ambulanceId })
              : await rejectRequestAction({ requestId: offer.requestId });
          const parsed = actionResultSchema.safeParse(raw);
          const result = parsed.success ? parsed.data : { ok: false };
          if (!mountedRef.current) return;

          if (!result.ok) {
            const gone =
              result.message?.includes('no longer available') ||
              result.message?.includes('Another vendor');
            if (gone) setOffer(null);
            setNotice(result.message || 'Could not update this request.');
            return;
          }

          setOffer(null);
          if (action === 'accept' && result.bookingId) {
            router.push(`/vendor/trips/${result.bookingId}`);
            router.refresh();
          } else {
            setNotice(result.message || 'Request updated.');
            router.refresh();
          }
        } catch {
          if (mountedRef.current) setNotice('Could not update this request.');
        }
      });
    },
    [ambulanceId, offer, router]
  );

  const remainingMs = offer ? Math.max(0, Date.parse(offer.expiresAt) - now) : 0;
  const totalMs = offer
    ? Math.max(1, Date.parse(offer.expiresAt) - Date.parse(offer.sentAt))
    : 1;
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  const dismiss = useCallback(() => {
    setOffer(null);
  }, []);

  if (!offer && !notice) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-3 p-3 sm:p-4">
      {notice && (
        <div className="pointer-events-auto w-full max-w-lg">
          <Alert role="status" aria-live="polite">
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        </div>
      )}

      {offer && (
        <div className="pointer-events-auto w-full max-w-lg rounded-xl border-2 border-emergency bg-white p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="emergency">New trip offer</Badge>
                <span className="text-xs text-navy-400">{offer.categoryName}</span>
              </div>
              <h2 className="mt-1 text-lg font-bold">{offer.customerName}</h2>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss offer"
              className="rounded-md p-1 text-navy-400 hover:bg-surface hover:text-navy"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative mt-3">
            <div className="flex items-center justify-between text-xs text-navy-400">
              <span className="flex items-center gap-1">
                <Clock3 className="h-3.5 w-3.5" />
                Expires in {remainingSeconds}s
              </span>
              <span>{distanceLabel(offer.distanceKm)} away</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-navy-100">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  remainingSeconds <= 10 ? 'bg-emergency' : 'bg-emerald-500'
                )}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="mt-3 space-y-2 text-sm">
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
              <span>{offer.pickupAddress}</span>
            </p>
            <p className="flex items-start gap-2">
              <Navigation2 className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
              <span>{offer.destinationText || 'Destination on file'}</span>
            </p>
            <div className="flex items-center justify-between rounded-lg bg-surface p-3">
              <span>Booking fee {formatCurrency(offer.bookingFee)}</span>
              <span className="font-bold">Est. {formatCurrency(offer.estimatedFare)}</span>
            </div>
          </div>

          {offer.ambulances.length === 0 ? (
            <p className="mt-3 rounded-md border border-dashed border-navy-200 p-3 text-sm text-navy-400">
              No available {offer.categoryName.toLowerCase()} in your fleet right now. Reject this
              offer or add an ambulance.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              <label htmlFor="offer-ambulance" className="text-xs font-semibold text-navy-500">
                Ambulance to send
              </label>
              <Select value={ambulanceId} onValueChange={setAmbulanceId}>
                <SelectTrigger id="offer-ambulance" aria-label="Ambulance to send">
                  <SelectValue placeholder="Select an ambulance" />
                </SelectTrigger>
                <SelectContent>
                  {offer.ambulances.map((ambulance) => (
                    <SelectItem key={ambulance.id} value={ambulance.id}>
                      <span className="flex items-center gap-2">
                        <Ambulance className="h-4 w-4" />
                        {ambulance.vehicleNumber}
                        {ambulance.model ? ` · ${ambulance.model}` : ''}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => respond('reject')}
            >
              Reject
            </Button>
            <Button
              type="button"
              variant="emergency"
              disabled={pending || !ambulanceId || remainingMs <= 0}
              onClick={() => respond('accept')}
            >
              <PhoneCall className="h-4 w-4" />
              {pending ? 'Sending…' : 'Accept trip'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
