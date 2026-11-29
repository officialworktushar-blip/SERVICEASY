import type { LatLng, MapProvider, Place } from './types';

type NominatimItem = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  category?: string;
};

function normalize(item: NominatimItem): Place {
  const parts = item.display_name.split(',').map((part) => part.trim()).filter(Boolean);
  return {
    id: String(item.place_id),
    label: parts[0] || item.display_name,
    address: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type || item.category
  };
}

async function request(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  return (await response.json()) as NominatimItem | NominatimItem[] | { error?: string };
}

export const osmProvider: MapProvider = {
  id: 'osm',
  async search(query, signal) {
    if (query.trim().length < 3) return [];
    const data = await request(`/api/geocode?q=${encodeURIComponent(query.trim())}`, signal);
    return Array.isArray(data) ? data.map(normalize) : [];
  },
  async reverse({ lat, lng }, signal) {
    const data = await request(
      `/api/geocode?lat=${lat}&lng=${lng}`,
      signal
    );
    if (Array.isArray(data) || !('place_id' in data)) return null;
    return normalize(data as unknown as NominatimItem);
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
