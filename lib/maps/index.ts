import { publicEnv } from '@/lib/env';
import { osmProvider } from './osm';
import type { MapProvider } from './types';

export function getMapProvider(): MapProvider {
  return publicEnv.mapsProvider === 'google' ? osmProvider : osmProvider;
}

export type { LatLng, MapProvider, Place, DirectionsMode } from './types';
