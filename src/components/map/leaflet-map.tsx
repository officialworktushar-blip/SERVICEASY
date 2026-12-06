'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { toLatLngTuple } from '@/lib/maps/coords';
import type { LatLng } from '@/src/lib/maps/types';
import { cn } from '@/lib/utils';

export type MapMarker = {
  id: string;
  position: LatLng;
  label?: string;
  detail?: string;
  variant?: 'ambulance' | 'available' | 'hospital' | 'pickup' | 'offline' | 'busy' | 'cluster';
  heading?: number | null;
  draggable?: boolean;
  selected?: boolean;
  popup?: ReactNode;
};

export type MapPolyline = {
  id: string;
  points: LatLng[];
  color?: string;
};

type LeafletMapProps = {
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

const markerPaths: Record<NonNullable<MapMarker['variant']>, string> = {
  ambulance: '<path d="M12 5v14M5 12h14"/>',
  available: '<path d="M12 5v14M5 12h14"/>',
  hospital: '<path d="M12 5v14M5 12h14"/>',
  pickup: '<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  busy: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>',
  cluster: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  offline: '<path d="M5 12h14"/>'
};

function markerIcon(marker: MapMarker) {
  const key = marker.variant || 'ambulance';
  const canRotate = key === 'ambulance' || key === 'available' || key === 'busy';
  const degrees =
    canRotate && typeof marker.heading === 'number' && Number.isFinite(marker.heading)
      ? Math.round(((marker.heading % 360) + 360) % 360)
      : 0;
  const style = degrees ? ` style="transform: rotate(${degrees}deg)"` : '';
  const selectedClass = marker.selected ? ' serviceasy-marker--selected' : '';
  const size = marker.selected ? 40 : 32;

  return L.divIcon({
    className: '',
    html: `<div class="serviceasy-marker serviceasy-marker--${key}${selectedClass}"${style}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${markerPaths[key]}</svg></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 2)]
  });
}

function spreadDuplicateMarkers(markers: MapMarker[]): MapMarker[] {
  const counts = new Map<string, number>();
  const occurrences = new Map<number, number>();
  const seen = new Map<string, number>();

  markers.forEach((marker) => {
    const key = `${marker.position.lat.toFixed(6)},${marker.position.lng.toFixed(6)}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  markers.forEach((marker, index) => {
    const key = `${marker.position.lat.toFixed(6)},${marker.position.lng.toFixed(6)}`;
    if ((counts.get(key) || 0) < 2) return;
    const occurrence = seen.get(key) || 0;
    seen.set(key, occurrence + 1);
    occurrences.set(index, occurrence);
  });

  if (occurrences.size === 0) return markers;

  return markers.map((marker, index) => {
    const occurrence = occurrences.get(index);
    if (occurrence === undefined) return marker;
    const angle = occurrence * 2.399963229728653;
    const radius = 0.0009 * Math.sqrt(occurrence);
    return {
      ...marker,
      position: {
        lat: marker.position.lat + Math.sin(angle) * radius,
        lng: marker.position.lng + Math.cos(angle) * radius
      }
    };
  });
}

function ClickHandler({ onPick }: { onPick?: (position: LatLng) => void }) {
  useMapEvents({
    click(event) {
      onPick?.({ lat: event.latlng.lat, lng: event.latlng.lng });
    }
  });
  return null;
}

function BoundsUpdater({ points }: { points?: LatLng[] }) {
  const map = useMap();
  const latestPoints = useRef(points);
  latestPoints.current = points;
  const pointsKey = points?.map((point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`).join(';') || '';

  useEffect(() => {
    const stablePoints = latestPoints.current;
    if (!stablePoints || stablePoints.length < 2) return;
    const bounds = L.latLngBounds(stablePoints.map(toLatLngTuple));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
  }, [map, pointsKey]);
  return null;
}

function CenterUpdater({ center }: { center: LatLng }) {
  const map = useMap();
  const lat = center.lat;
  const lng = center.lng;
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [map, lat, lng]);
  return null;
}

function FocusFlyTo({
  position,
  markerId,
  markerRefs,
  zoom
}: {
  position: LatLng | null | undefined;
  markerId: string | null | undefined;
  markerRefs: RefObject<Map<string, L.Marker>>;
  zoom: number;
}) {
  const map = useMap();
  const lat = position?.lat;
  const lng = position?.lng;

  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    map.flyTo([lat, lng], zoom);
    const marker = markerId ? markerRefs.current?.get(markerId) : undefined;
    marker?.openPopup();
  }, [map, lat, lng, markerId, markerRefs, zoom]);
  return null;
}

function MapSizeKeeper() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const invalidate = () => map.invalidateSize();
    invalidate();
    const timer = window.setTimeout(invalidate, 250);
    const observer = new ResizeObserver(invalidate);
    observer.observe(container);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

export default function LeafletMap({
  center,
  zoom = 13,
  markers = [],
  polylines = [],
  className,
  onPick,
  onMarkerDragEnd,
  onMarkerClick,
  fitTo,
  focus,
  focusZoom = 15,
  focusMarkerId
}: LeafletMapProps) {
  const visibleMarkers = spreadDuplicateMarkers(markers);
  const markerRefs = useRef(new Map<string, L.Marker>());

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      scrollWheelZoom
      className={cn('h-full w-full', className)}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickHandler onPick={onPick} />
      <CenterUpdater center={center} />
      <BoundsUpdater points={fitTo} />
      <FocusFlyTo position={focus} markerId={focusMarkerId} markerRefs={markerRefs} zoom={focusZoom} />
      <MapSizeKeeper />
      {polylines.map((line) => (
        <Polyline
          key={line.id}
          positions={line.points.map(toLatLngTuple)}
          pathOptions={{ color: line.color || '#d7263d', weight: 4, opacity: 0.8 }}
        />
      ))}
      {visibleMarkers.map((marker) => (
        <Marker
          key={marker.id}
          ref={(instance) => {
            if (instance) {
              markerRefs.current.set(marker.id, instance);
            } else {
              markerRefs.current.delete(marker.id);
            }
          }}
          position={toLatLngTuple(marker.position)}
          icon={markerIcon(marker)}
          draggable={marker.draggable}
          eventHandlers={{
            click() {
              onMarkerClick?.(marker.id);
            },
            dragend(event) {
              const target: unknown = event.target;
              if (!(target instanceof L.Marker)) return;
              const position = target.getLatLng();
              onMarkerDragEnd?.(marker.id, { lat: position.lat, lng: position.lng });
            }
          }}
        >
          {(marker.popup || marker.label || marker.detail) && (
            <Popup>
              {marker.popup ?? (
                <>
                  {marker.label && <strong className="block text-sm">{marker.label}</strong>}
                  {marker.detail && <span className="text-xs text-slate-600">{marker.detail}</span>}
                </>
              )}
            </Popup>
          )}
        </Marker>
      ))}
    </MapContainer>
  );
}
