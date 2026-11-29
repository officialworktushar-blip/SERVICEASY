export type LatLng = { lat: number; lng: number };

export type FareInput = {
  pickup: LatLng;
  destination: LatLng;
  basePrice: number;
  perKmPrice: number;
  bookingFee: number;
};

export type FareBreakdown = {
  distanceKm: number;
  basePrice: number;
  perKmPrice: number;
  distanceCharge: number;
  estimatedFare: number;
  bookingFee: number;
  totalEstimate: number;
};

export function haversineKm(from: LatLng, to: LatLng) {
  const earthRadiusKm = 6371;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calculateFare(input: FareInput): FareBreakdown {
  const rawDistance = haversineKm(input.pickup, input.destination);
  const distanceKm = Math.max(1, Math.round(rawDistance * 100) / 100);
  const distanceCharge = Math.round(distanceKm * input.perKmPrice);
  const estimatedFare = Math.round(input.basePrice + distanceCharge);

  return {
    distanceKm,
    basePrice: Math.round(input.basePrice),
    perKmPrice: input.perKmPrice,
    distanceCharge,
    estimatedFare,
    bookingFee: Math.round(input.bookingFee),
    totalEstimate: Math.round(input.bookingFee + estimatedFare)
  };
}
