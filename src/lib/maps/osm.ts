import { z } from 'zod';
import { sanitizeDisplayText } from '@/lib/validation';
import type { LatLng, MapProvider, Place } from './types';

export const nominatimItemSchema = z.object({
  place_id: z.number().int().nonnegative(),
  display_name: z.string().max(1000),
  lat: z.string(),
  lon: z.string(),
  type: z.string().optional(),
  category: z.string().optional()
});

type NominatimItem = z.infer<typeof nominatimItemSchema>;

export function isNominatimItem(value: unknown): value is NominatimItem {
  return nominatimItemSchema.safeParse(value).success;
}

export function sanitizeNominatimItem(item: NominatimItem) {
  return {
    ...item,
    display_name: sanitizeDisplayText(item.display_name, 300),
    type: item.type ? sanitizeDisplayText(item.type, 40) : undefined,
    category: item.category ? sanitizeDisplayText(item.category, 40) : undefined
  };
}

export function parseNominatimItems(value: unknown): NominatimItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isNominatimItem).map(sanitizeNominatimItem);
}

function normalize(item: NominatimItem): Place {
  const address = sanitizeDisplayText(item.display_name, 300);
  const parts = address.split(',').map((part) => part.trim()).filter(Boolean);
  return {
    id: String(item.place_id).slice(0, 40),
    label: parts[0] || address,
    address,
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type || item.category
  };
}

async function request(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  const data: unknown = await response.json();
  return data;
}

export const osmProvider: MapProvider = {
  id: 'osm',
  async search(query, signal) {
    if (query.trim().length < 3) return [];
    const data = await request(`/api/geocode?q=${encodeURIComponent(query.trim())}`, signal);
    if (!Array.isArray(data)) return [];
    return data.filter(isNominatimItem).map(normalize);
  },
  async reverse({ lat, lng }, signal) {
    const data = await request(`/api/geocode?lat=${lat}&lng=${lng}`, signal);
    return isNominatimItem(data) ? normalize(data) : null;
  },
  directionsUrl(origin, destination, mode = 'driving') {
    const params = new URLSearchParams({
      api: '1',
      origin: `${origin.lat},${origin.lng}`,
      destination: `${destination.lat},${destination.lng}`,
      travelmode: mode === 'walking' ? 'walking' : 'driving'
    });
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }
};
