import type { VendorLocation } from '@/lib/vendor-documents';

const cityCoordinates: Record<string, { lat: number; lng: number }> = {
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  'new delhi': { lat: 28.6139, lng: 77.209 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  pune: { lat: 18.5204, lng: 73.8567 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  patna: { lat: 25.5941, lng: 85.1376 },
  chapra: { lat: 25.8926, lng: 84.7322 },
  saran: { lat: 25.8926, lng: 84.7322 }
};

export function defaultVendorLocation(address: string, city: string): VendorLocation {
  const normalizedCity = city.trim().toLowerCase().replace(/\s+/g, ' ');
  const match = Object.entries(cityCoordinates).find(([name]) => name === normalizedCity);
  const coordinates = match?.[1] ?? { lat: 19.076, lng: 72.8777 };
  const location: VendorLocation = { lat: coordinates.lat, lng: coordinates.lng };
  if (address) location.address = address;
  return location;
}
