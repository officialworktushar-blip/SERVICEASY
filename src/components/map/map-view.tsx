'use client';

import dynamic from 'next/dynamic';
import { MapSkeleton } from '@/components/shared/state';
import { cn } from '@/lib/utils';
import type { LatLng } from '@/src/lib/maps/types';
import type { MapMarker, MapPolyline } from './leaflet-map';

const LeafletMap = dynamic(() => import('./leaflet-map'), {
  ssr: false,
  loading: () => <MapSkeleton />
});

export type MapViewProps = {
  center: LatLng;
  zoom?: number;
  markers?: MapMarker[];
  polylines?: MapPolyline[];
  className?: string;
  onPick?: (position: LatLng) => void;
  onMarkerDragEnd?: (id: string, position: LatLng) => void;
  onMarkerClick?: (id: string) => void;
  fitTo?: LatLng[];
  focus?: LatLng | null;
  focusZoom?: number;
  focusMarkerId?: string | null;
};

export function MapView({ className, ...props }: MapViewProps) {
  return (
    <div className={cn('h-80 w-full overflow-hidden rounded-lg border border-navy-100', className)}>
      <LeafletMap {...props} />
    </div>
  );
}

export type { MapMarker, MapPolyline } from './leaflet-map';
