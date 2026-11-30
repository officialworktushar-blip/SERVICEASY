'use client';

import { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { getMapProvider } from '@/src/lib/maps';
import type { LatLng, Place } from '@/src/lib/maps/types';
import { MapView, type MapMarker } from './map-view';

export type PickedLocation = {
  lat: number | null;
  lng: number | null;
  address: string;
};

type LocationPickerProps = {
  value: PickedLocation;
  onChange: (value: PickedLocation) => void;
  defaultCenter?: LatLng;
  className?: string;
};

export function LocationPicker({
  value,
  onChange,
  defaultCenter = { lat: 28.6139, lng: 77.209 },
  className
}: LocationPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [latText, setLatText] = useState(value.lat === null ? '' : String(value.lat));
  const [lngText, setLngText] = useState(value.lng === null ? '' : String(value.lng));
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setLatText(value.lat === null ? '' : String(value.lat));
  }, [value.lat]);

  useEffect(() => {
    setLngText(value.lng === null ? '' : String(value.lng));
  }, [value.lng]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (!active) return;
      setSearching(true);
      setSearchError(null);
      try {
        const places = await getMapProvider().search(trimmed, controller.signal);
        if (!active) return;
        setResults(places);
      } catch (error) {
        const isAbortError = error instanceof Error && error.name === 'AbortError';
        if (active && !isAbortError) {
          setSearchError('Address search is unavailable. Enter coordinates manually.');
        }
      } finally {
        if (active) setSearching(false);
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const center: LatLng =
    value.lat !== null && value.lng !== null
      ? { lat: value.lat, lng: value.lng }
      : defaultCenter;

  const markers: MapMarker[] =
    value.lat !== null && value.lng !== null
      ? [
          {
            id: 'picked',
            position: center,
            label: value.address || 'Picked location',
            variant: 'pickup',
            draggable: true
          }
        ]
      : [];

  function applyPosition(lat: number, lng: number, address?: string) {
    onChange({ lat, lng, address: address ?? value.address });
    if (address === undefined) {
      void getMapProvider()
        .reverse({ lat, lng })
        .then((place) => {
          if (place && mountedRef.current) onChange({ lat, lng, address: place.address });
        })
        .catch(() => undefined);
    }
  }

  function selectPlace(place: Place) {
    setQuery(place.label);
    setResults([]);
    onChange({ lat: place.lat, lng: place.lng, address: place.address });
  }

  function useCurrentLocation() {
    if (typeof navigator === 'undefined' || typeof navigator.geolocation?.getCurrentPosition !== 'function') {
      setSearchError('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setSearchError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mountedRef.current) return;
        setLocating(false);
        applyPosition(position.coords.latitude, position.coords.longitude);
      },
      () => {
        if (!mountedRef.current) return;
        setLocating(false);
        setSearchError('Could not get your location. Check browser permissions.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function changeLat(text: string) {
    setLatText(text);
    const parsed = Number(text);
    if (text !== '' && Number.isFinite(parsed) && parsed >= -90 && parsed <= 90) {
      onChange({ ...value, lat: parsed });
    }
  }

  function changeLng(text: string) {
    setLngText(text);
    const parsed = Number(text);
    if (text !== '' && Number.isFinite(parsed) && parsed >= -180 && parsed <= 180) {
      onChange({ ...value, lng: parsed });
    }
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="space-y-2">
        <Label htmlFor="location-search">Search address</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
          <Input
            id="location-search"
            className="pl-9"
            placeholder="Start typing an area, street or landmark"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
          {searching && (
            <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-navy-400" />
          )}
        </div>
        {results.length > 0 && (
          <div className="max-h-56 overflow-y-auto rounded-md border border-navy-100 bg-white shadow-card">
            {results.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => selectPlace(place)}
                className="flex w-full items-start gap-2 border-b border-navy-50 px-3 py-2 text-left last:border-0 hover:bg-surface"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
                <span>
                  <span className="block text-sm font-semibold">{place.label}</span>
                  <span className="block text-xs text-navy-400">{place.address}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {searchError && <p className="text-xs font-medium text-emergency-700">{searchError}</p>}
      </div>

      <Button type="button" variant="outline" size="sm" onClick={useCurrentLocation} disabled={locating}>
        {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
        {locating ? 'Locating…' : 'Use my current location'}
      </Button>

      <MapView
        center={center}
        markers={markers}
        className="h-72"
        onPick={({ lat, lng }) => applyPosition(lat, lng)}
        onMarkerDragEnd={(_id, position) => applyPosition(position.lat, position.lng)}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="location-lat">Latitude</Label>
          <Input
            id="location-lat"
            type="number"
            step="any"
            inputMode="decimal"
            placeholder="28.6139"
            value={latText}
            onChange={(event) => changeLat(event.target.value)}
            onBlur={() => {
              if (latText === '' && value.lat !== null) onChange({ ...value, lat: null });
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="location-lng">Longitude</Label>
          <Input
            id="location-lng"
            type="number"
            step="any"
            inputMode="decimal"
            placeholder="77.2090"
            value={lngText}
            onChange={(event) => changeLng(event.target.value)}
            onBlur={() => {
              if (lngText === '' && value.lng !== null) onChange({ ...value, lng: null });
            }}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="location-address">Address shown to customers</Label>
        <Input
          id="location-address"
          placeholder="Full address or landmark"
          value={value.address}
          onChange={(event) => onChange({ ...value, address: event.target.value })}
        />
      </div>
    </div>
  );
}
