'use client';

import dynamic from 'next/dynamic';
import type { LatLng } from '@/lib/maps/types';
import type { MapMarker } from './leaflet-map';
import { MapSkeleton } from '@/components/shared/state';

const LeafletMap = dynamic(() => import('./leaflet-map'), {
  ssr: false,
  loading: () => <MapSkeleton />
});

type MapCanvasProps = {
  center: LatLng;
  zoom?: number;
  markers?: MapMarker[];
  className?: string;
  onPick?: (position: LatLng) => void;
  onMarkerDragEnd?: (id: string, position: LatLng) => void;
  fitTo?: LatLng[];
};

export function MapCanvas(props: MapCanvasProps) {
  return <LeafletMap {...props} />;
}

export type { MapMarker };
