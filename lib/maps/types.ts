export type LatLng = { lat: number; lng: number };

export type Place = {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  type?: string;
};

export type DirectionsMode = 'driving' | 'walking';

export interface MapProvider {
  id: 'osm' | 'google';
  search(query: string, signal?: AbortSignal): Promise<Place[]>;
  reverse(position: LatLng, signal?: AbortSignal): Promise<Place | null>;
  directionsUrl(origin: LatLng, destination: LatLng, mode?: DirectionsMode): string;
}
