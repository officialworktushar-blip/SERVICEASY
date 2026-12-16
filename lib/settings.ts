import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { settingsMutationSchema } from '@/lib/validation';
import { isJson, isRecord } from '@/lib/utils';

export type AppSettings = {
  bookingFee: number;
  initialRadiusKm: number;
  radiusStepKm: number;
  expandEverySeconds: number;
  maxRadiusKm: number;
  notifyCount: number;
  acceptTimeoutSeconds: number;
  vendorOfferCount: number;
  vendorOfferTimeoutSeconds: number;
  responderStaleTimeoutSeconds: number;
  supportPhone: string;
};

export const defaultSettings: AppSettings = {
  bookingFee: 49,
  initialRadiusKm: 5,
  radiusStepKm: 5,
  expandEverySeconds: 60,
  maxRadiusKm: 20,
  notifyCount: 5,
  acceptTimeoutSeconds: 60,
  vendorOfferCount: 5,
  vendorOfferTimeoutSeconds: 60,
  responderStaleTimeoutSeconds: 60,
  supportPhone: '+910000000000'
};

function asRecord(value: Json | undefined): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return isRecord(value) ? value : {};
  }
  return {};
}

function numberOr(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringOr(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export async function getAppSettings(): Promise<AppSettings> {
  const supabase = createClient();
  const { data } = await supabase.from('settings').select('key, value');
  const values = new Map<string, Json>();
  for (const row of data ?? []) {
    if (isJson(row.value)) values.set(row.key, row.value);
  }

  const booking = asRecord(values.get('booking_fee'));
  const radii = asRecord(values.get('radii'));
  const notify = asRecord(values.get('notify_count'));
  const accept = asRecord(values.get('accept_timeout_seconds'));
  const vendorOffer = asRecord(values.get('vendor_offer_count'));
  const vendorTimeout = asRecord(values.get('vendor_offer_timeout_seconds'));
  const stale = asRecord(values.get('responder_stale_timeout'));
  const support = asRecord(values.get('support_phone'));

  const legacyKm: unknown[] = Array.isArray(radii.km) ? radii.km : [];
  const firstLegacyKm = typeof legacyKm[0] === 'number' ? legacyKm[0] : undefined;
  const lastLegacy = legacyKm[legacyKm.length - 1];
  const lastLegacyKm = typeof lastLegacy === 'number' ? lastLegacy : undefined;

  return settingsMutationSchema.parse({
    bookingFee: numberOr(booking.amount, defaultSettings.bookingFee),
    initialRadiusKm: numberOr(radii.initial_km, firstLegacyKm ?? defaultSettings.initialRadiusKm),
    radiusStepKm: numberOr(radii.step_km, defaultSettings.radiusStepKm),
    expandEverySeconds: numberOr(radii.expand_every_seconds, defaultSettings.expandEverySeconds),
    maxRadiusKm: numberOr(radii.max_km, lastLegacyKm ?? defaultSettings.maxRadiusKm),
    notifyCount: numberOr(notify.count, defaultSettings.notifyCount),
    acceptTimeoutSeconds: numberOr(accept.seconds, defaultSettings.acceptTimeoutSeconds),
    vendorOfferCount: numberOr(vendorOffer.count, defaultSettings.vendorOfferCount),
    vendorOfferTimeoutSeconds: numberOr(
      vendorTimeout.seconds,
      defaultSettings.vendorOfferTimeoutSeconds
    ),
    responderStaleTimeoutSeconds: numberOr(stale.seconds, defaultSettings.responderStaleTimeoutSeconds),
    supportPhone: stringOr(support.number, defaultSettings.supportPhone)
  });
}

export async function saveAppSettings(values: AppSettings, adminId: string) {
  const supabase = createClient();
  const updatedAt = new Date().toISOString();

  const rows: { key: string; value: Json; description: string }[] = [
    {
      key: 'booking_fee',
      value: { amount: values.bookingFee },
      description: 'Fixed booking fee in INR charged before dispatch.'
    },
    {
      key: 'radii',
      value: {
        initial_km: values.initialRadiusKm,
        step_km: values.radiusStepKm,
        max_km: values.maxRadiusKm,
        expand_every_seconds: values.expandEverySeconds
      },
      description: 'Dispatch search radii and expansion interval.'
    },
    {
      key: 'notify_count',
      value: { count: values.notifyCount },
      description: 'Number of nearest responders notified at once.'
    },
    {
      key: 'accept_timeout_seconds',
      value: { seconds: values.acceptTimeoutSeconds },
      description: 'Time a responder has to accept before the request expires.'
    },
    {
      key: 'vendor_offer_count',
      value: { count: values.vendorOfferCount },
      description: 'Number of nearest ambulance vendors offered a paid booking.'
    },
    {
      key: 'vendor_offer_timeout_seconds',
      value: { seconds: values.vendorOfferTimeoutSeconds },
      description: 'Time a vendor has to accept a booking offer before it expires.'
    },
    {
      key: 'responder_stale_timeout',
      value: { seconds: values.responderStaleTimeoutSeconds },
      description: 'Seconds before an inactive responder is marked offline.'
    },
    {
      key: 'support_phone',
      value: { number: values.supportPhone },
      description: 'Customer support and emergency contact number.'
    }
  ];

  for (const row of rows) {
    const { error } = await supabase.from('settings').upsert({
      key: row.key,
      value: row.value,
      description: row.description,
      updated_at: updatedAt,
      updated_by: adminId
    });
    if (error) throw new Error(error.message);
  }
}
