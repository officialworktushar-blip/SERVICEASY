import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAppSettings, type AppSettings } from '@/lib/settings';
import { refundNoAmbulanceFound } from '@/src/lib/payments/refund';

type AdminClient = ReturnType<typeof createAdminClient>;

export type DispatchCounts = {
  expired: number;
  expanded: number;
  requests: number;
  noAmbulanceFound: number;
  failed: number;
};

export type DispatchSummary = DispatchCounts & {
  bookings: number;
};

const searchingBookingSchema = z.object({
  id: z.string().uuid(),
  status: z.literal('searching'),
  search_started_at: z.string().nullable(),
  search_radius_km: z.coerce.number().nonnegative(),
  created_at: z.string()
});

const sentRequestSchema = z.object({
  id: z.string().uuid(),
  sent_at: z.string(),
  expires_at: z.string().nullable()
});

const candidateSchema = z.object({
  vendor_id: z.string().uuid(),
  ambulance_id: z.string().uuid(),
  distance_km: z.coerce.number().nonnegative()
});

function emptyCounts(): DispatchCounts {
  return { expired: 0, expanded: 0, requests: 0, noAmbulanceFound: 0, failed: 0 };
}

function timestampMs(value: string | null | undefined) {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function runDispatchForBooking(
  bookingId: string,
  providedSettings?: AppSettings,
  providedAdmin?: AdminClient
): Promise<DispatchCounts> {
  const counts = emptyCounts();
  const client = providedAdmin ?? createAdminClient();
  const settings = providedSettings ?? (await getAppSettings());
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  const { data: bookingRow, error: bookingError } = await client
    .from('bookings')
    .select('id, status, search_started_at, search_radius_km, created_at')
    .eq('id', bookingId)
    .maybeSingle();

  if (bookingError) throw new Error('Could not load the booking for dispatch.');

  const booking = searchingBookingSchema.safeParse(bookingRow);
  if (!booking.success) return counts;

  const { data: expiredRows, error: expireError } = await client
    .from('booking_requests')
    .update({ status: 'expired', responded_at: nowIso })
    .eq('booking_id', bookingId)
    .eq('status', 'sent')
    .lt('expires_at', nowIso)
    .select('id');

  if (expireError) throw new Error('Could not expire stale dispatch requests.');
  counts.expired = expiredRows?.length ?? 0;

  const { data: sentRows, error: sentError } = await client
    .from('booking_requests')
    .select('id, sent_at, expires_at')
    .eq('booking_id', bookingId)
    .eq('status', 'sent');

  if (sentError) throw new Error('Could not check active dispatch requests.');

  const sentRequests = z.array(sentRequestSchema).safeParse(sentRows ?? []);
  if (!sentRequests.success) throw new Error('Active dispatch requests were invalid.');

  const startedAtMs =
    timestampMs(booking.data.search_started_at) ?? timestampMs(booking.data.created_at) ?? nowMs;
  const elapsedSeconds = Math.max(0, (nowMs - startedAtMs) / 1000);
  const expansionSteps = Math.floor(elapsedSeconds / settings.expandEverySeconds);
  const targetRadius = Math.min(
    settings.maxRadiusKm,
    Math.max(
      settings.initialRadiusKm,
      Number(booking.data.search_radius_km),
      settings.initialRadiusKm + expansionSteps * settings.radiusStepKm
    )
  );

  if (targetRadius > Number(booking.data.search_radius_km)) {
    const { error: radiusError } = await client
      .from('bookings')
      .update({ search_radius_km: targetRadius, updated_at: nowIso })
      .eq('id', bookingId)
      .eq('status', 'searching');

    if (radiusError) throw new Error('Could not expand the search radius.');
    counts.expanded = 1;
  }

  const maxSteps = Math.max(
    0,
    Math.ceil((settings.maxRadiusKm - settings.initialRadiusKm) / settings.radiusStepKm)
  );
  const radiusWindowSeconds = Math.max(
    settings.expandEverySeconds,
    settings.vendorOfferTimeoutSeconds
  );
  const noAmbulanceDeadlineMs =
    startedAtMs + (maxSteps + 1) * radiusWindowSeconds * 1000;

  if (nowMs >= noAmbulanceDeadlineMs && sentRequests.data.length === 0) {
    const result = await refundNoAmbulanceFound(
      {
        bookingId,
        reason: 'No ambulance found'
      },
      { actor: 'cron', adminId: null }
    );
    if (result.ok) counts.noAmbulanceFound = 1;
    return counts;
  }

  if (sentRequests.data.length > 0) return counts;

  const { data: candidateRows, error: candidateError } = await client.rpc(
    'find_nearby_vendor_ambulances',
    {
      p_booking_id: bookingId,
      p_radius_km: targetRadius,
      p_limit: settings.vendorOfferCount
    }
  );

  if (candidateError) throw new Error('Nearby vendor ambulance lookup failed.');

  const candidates = z.array(candidateSchema).safeParse(candidateRows ?? []);
  if (!candidates.success) throw new Error('Nearby vendor ambulance response was invalid.');
  if (candidates.data.length === 0) return counts;

  const expiresAt = new Date(nowMs + settings.vendorOfferTimeoutSeconds * 1000).toISOString();

  // booking_requests has a partial unique index on (booking_id, vendor_id)
  // that PostgREST cannot target with ON CONFLICT, so rows are inserted
  // individually; a concurrent dispatch run simply skips duplicates.
  for (const candidate of candidates.data) {
    const { data: inserted, error: insertError } = await client
      .from('booking_requests')
      .insert({
        booking_id: bookingId,
        vendor_id: candidate.vendor_id,
        suggested_ambulance_id: candidate.ambulance_id,
        status: 'sent',
        distance_km: candidate.distance_km,
        sent_at: nowIso,
        expires_at: expiresAt,
        responded_at: null
      })
      .select('id');

    if (insertError) {
      const duplicate =
        insertError.code === '23505' ||
        (insertError.message || '').includes('booking_requests_booking_vendor_key');
      if (!duplicate) {
        console.error('[dispatch] request insert failed', {
          bookingId,
          vendorId: candidate.vendor_id,
          message: insertError.message,
          code: insertError.code
        });
        counts.failed += 1;
        continue;
      }
      continue;
    }
    counts.requests += inserted?.length ?? 0;
  }

  return counts;
}

export async function runDispatch(): Promise<DispatchSummary> {
  const settings = await getAppSettings();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('bookings')
    .select('id, status, search_started_at, search_radius_km, created_at')
    .eq('status', 'searching')
    .order('search_started_at', { ascending: true });

  if (error) throw new Error('Could not load active bookings.');

  const bookings = z.array(searchingBookingSchema).safeParse(data ?? []);
  if (!bookings.success) throw new Error('Active booking response was invalid.');

  const summary: DispatchSummary = {
    ...emptyCounts(),
    bookings: bookings.data.length
  };

  for (const booking of bookings.data) {
    try {
      const counts = await runDispatchForBooking(booking.id, settings, admin);
      summary.expired += counts.expired;
      summary.expanded += counts.expanded;
      summary.requests += counts.requests;
      summary.noAmbulanceFound += counts.noAmbulanceFound;
      summary.failed += counts.failed;
    } catch {
      summary.failed += 1;
      console.error('[dispatch] booking dispatch failed', { bookingId: booking.id });
    }
  }

  return summary;
}
