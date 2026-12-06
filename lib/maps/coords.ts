import { z } from 'zod';
import type { LatLng } from './types';

const latLngSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180)
});

export type CoordinateSource = { lat?: unknown; lng?: unknown } | null | undefined;

/**
 * Leaflet and react-leaflet expect positions as [lat, lng] tuples.
 * PostGIS stores points as (lng, lat) — never mix the two orders.
 */
export function toLatLngTuple(point: LatLng): [number, number] {
  return [point.lat, point.lng];
}

/** Validate raw coordinate input and return a LatLng, or null when invalid. */
export function parseLatLng(input: CoordinateSource): LatLng | null {
  if (!input || input.lat === null || input.lat === undefined) return null;
  if (input.lng === null || input.lng === undefined) return null;
  const parsed = latLngSchema.safeParse({
    lat: Number(input.lat),
    lng: Number(input.lng)
  });
  if (!parsed.success) return null;
  return { lat: parsed.data.lat, lng: parsed.data.lng };
}
