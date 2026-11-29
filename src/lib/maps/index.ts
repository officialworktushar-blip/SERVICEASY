import { osmProvider } from './osm';
import type { MapProvider } from './types';

export function getMapProvider(): MapProvider {
  return osmProvider;
}

export type { LatLng, MapProvider, Place, DirectionsMode } from './types';
