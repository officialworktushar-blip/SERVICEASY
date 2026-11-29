import { getAppSettings, defaultSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';
import type { LatLng } from '@/src/lib/fare';
import { calculateFare, type FareBreakdown } from '@/src/lib/fare';

export type BookingQuoteInput = {
  categoryId: string;
  pickupLat: number;
  pickupLng: number;
  hospitalId?: string | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  destinationText?: string | null;
  pickupText?: string | null;
};

export type BookingQuote = FareBreakdown & {
  pickupText: string;
  destination: LatLng;
  destinationText: string;
  hospitalName: string | null;
};

export type BookingQuoteResult =
  | { ok: true; quote: BookingQuote }
  | { ok: false; status: number; error: string };

export async function buildBookingQuote(input: BookingQuoteInput): Promise<BookingQuoteResult> {
  const supabase = createClient();
  const { data: category } = await supabase
    .from('ambulance_categories')
    .select('id, name, base_price, per_km_price, is_active, is_enquiry_only')
    .eq('id', input.categoryId)
    .maybeSingle();

  if (!category) return { ok: false, status: 404, error: 'Ambulance category not found.' };
  if (!category.is_active || category.is_enquiry_only) {
    return { ok: false, status: 400, error: 'This category cannot be booked online.' };
  }

  let destination: LatLng;
  let destinationText: string;
  let hospitalName: string | null = null;

  if (input.hospitalId) {
    const { data: hospital } = await supabase
      .from('hospitals')
      .select('id, name, address, lat, lng, is_active')
      .eq('id', input.hospitalId)
      .maybeSingle();
    if (!hospital || !hospital.is_active) {
      return { ok: false, status: 400, error: 'Selected hospital is not available.' };
    }
    destination = { lat: hospital.lat, lng: hospital.lng };
    destinationText = `${hospital.name}, ${hospital.address}`;
    hospitalName = hospital.name;
  } else if (input.destinationLat != null && input.destinationLng != null) {
    destination = { lat: input.destinationLat, lng: input.destinationLng };
    destinationText = input.destinationText?.trim() || 'Manually entered destination';
  } else {
    return { ok: false, status: 400, error: 'Choose a hospital or pin a destination.' };
  }

  let bookingFee = defaultSettings.bookingFee;
  try {
    bookingFee = (await getAppSettings()).bookingFee;
  } catch {}

  const fare = calculateFare({
    pickup: { lat: input.pickupLat, lng: input.pickupLng },
    destination,
    basePrice: category.base_price,
    perKmPrice: category.per_km_price,
    bookingFee
  });

  return {
    ok: true,
    quote: {
      ...fare,
      pickupText: input.pickupText?.trim() || 'Pinned pickup location',
      destination,
      destinationText,
      hospitalName
    }
  };
}
