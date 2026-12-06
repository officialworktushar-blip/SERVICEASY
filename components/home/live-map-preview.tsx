'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Crosshair, MapPin, Navigation, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MapSkeleton } from '@/components/shared/state';
import type { MapMarker } from '@/src/components/map';
import { parseLatLng } from '@/lib/maps/coords';
import type { LatLng } from '@/src/lib/maps/types';
import type { HomeHospital } from '@/components/home/home-data';

const MapView = dynamic(() => import('@/src/components/map').then((m) => m.MapView), {
  ssr: false,
  loading: () => <MapSkeleton className="h-full min-h-[360px]" />
});

type LiveMapPreviewProps = { hospitals: HomeHospital[] };

const DEFAULT_CENTER: LatLng = { lat: 19.076, lng: 72.8777 };

const DEMO_AMBULANCES: { id: string; position: LatLng; label: string }[] = [
  { id: 'demo-a1', position: { lat: 19.09, lng: 72.86 }, label: 'Demo Ambulance A' },
  { id: 'demo-a2', position: { lat: 19.06, lng: 72.9 }, label: 'Demo Ambulance B' },
  { id: 'demo-a3', position: { lat: 19.11, lng: 72.84 }, label: 'Demo Ambulance C' }
];

export function LiveMapPreview({ hospitals }: LiveMapPreviewProps) {
  const [center, setCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const markers = useMemo<MapMarker[]>(() => {
    const hospitalMarkers: MapMarker[] = hospitals
      .slice(0, 5)
      .flatMap((h) => {
        const position = parseLatLng(h);
        if (!position) return [];
        return [
          {
            id: `hospital-${h.id}`,
            position,
            label: h.name,
            detail: h.emergency_available ? 'Emergency available' : h.type,
            variant: 'hospital' as const
          }
        ];
      });
    const ambulanceMarkers: MapMarker[] = DEMO_AMBULANCES.map((a) => ({
      id: a.id,
      position: a.position,
      label: a.label,
      detail: 'Demo preview - not a live location',
      variant: 'ambulance'
    }));
    return [...hospitalMarkers, ...ambulanceMarkers];
  }, [hospitals]);

  const handleUseLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator) || typeof navigator.geolocation.getCurrentPosition !== 'function') {
      setLocationError('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        const nextCenter: LatLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCenter(nextCenter);
        setLocating(false);
      },
      () => {
        if (!mountedRef.current) return;
        setLocationError('Location permission denied or unavailable.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  return (
    <section id="live-map" className="scroll-mt-24 bg-white py-16 sm:py-20">
      <div className="container">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Live tracking</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Ambulances near you, tracked live</h2>
            <p className="mt-3 text-sm text-navy-500 sm:text-base">
              See how SERVICEASY tracks dispatch in real time. Once you book, you and your family can follow the
              ambulance from pickup to hospital.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                { icon: Radio, text: 'Live GPS tracking for every active trip' },
                { icon: Navigation, text: 'ETA updates as the ambulance moves' },
                { icon: MapPin, text: 'Nearest ambulance dispatch based on your location' }
              ].map((item) => (
                <li key={item.text} className="flex items-start gap-3 text-sm text-navy-700">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emergency-50 text-emergency">
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button type="button" variant="outline" onClick={handleUseLocation} disabled={locating}>
                <Crosshair className="h-4 w-4" aria-hidden="true" /> {locating ? 'Locating…' : 'Use my location'}
              </Button>
              <Button asChild variant="emergency">
                <Link href="/book">Book now</Link>
              </Button>
            </div>
            {locationError ? <p className="mt-3 text-xs font-medium text-emergency-700">{locationError}</p> : null}
            <div className="mt-6 flex flex-wrap gap-4 text-xs text-navy-500" aria-label="Map legend">
              <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-emergency" /> Ambulance (demo)</span>
              <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-navy" /> Hospital</span>
            </div>
            <p className="mt-2 text-xs text-navy-400">Demo preview: ambulance markers are not real-time public locations.</p>
          </div>
          <div className="h-[360px] overflow-hidden rounded-2xl border border-navy-100 shadow-card sm:h-[440px]">
            <MapView center={center} zoom={12} markers={markers} className="h-full min-h-0 w-full rounded-none border-0" />
          </div>
        </div>
      </div>
    </section>
  );
}
