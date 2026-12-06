'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Building2, MapPin, Phone, Search } from 'lucide-react';
import { MapView } from '@/src/components/map';
import type { MapMarker } from '@/src/components/map';
import type { LatLng } from '@/src/lib/maps/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseLatLng } from '@/lib/maps/coords';
import type { PublicHospital } from '@/lib/hospitals';
import { cn } from '@/lib/utils';

const defaultCenter: LatLng = { lat: 19.076, lng: 72.8777 };

function phoneHref(phone: string) {
  const match = phone.match(/\+?\d[\d\s().-]{7,}\d/);
  return match ? `tel:${match[0].replace(/[^\d+]/g, '')}` : '#';
}

function directionsHref(position: LatLng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${position.lat},${position.lng}`;
}

function HospitalPopup({ hospital, position }: { hospital: PublicHospital; position: LatLng }) {
  return (
    <div className="w-56 space-y-1.5 text-sm">
      <strong className="block font-bold">{hospital.name}</strong>
      <span className="block text-xs text-navy-500">{hospital.address}</span>
      <span className="block text-xs text-navy-400">{hospital.type}</span>
      {hospital.emergency_available && <Badge variant="success">24x7 Emergency</Badge>}
      {hospital.phone && (
        <a href={phoneHref(hospital.phone)} className="block text-xs font-semibold text-emergency">
          Call {hospital.phone}
        </a>
      )}
      <span className="flex flex-col gap-1 pt-1">
        <a
          href={directionsHref(position)}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold text-navy underline"
        >
          Get directions
        </a>
        <Link href={`/book?hospital=${hospital.id}`} className="text-xs font-semibold text-emergency underline">
          Book ambulance to this hospital
        </Link>
      </span>
    </div>
  );
}

export function HospitalsDirectory({ hospitals }: { hospitals: PublicHospital[] }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const itemRefs = useRef(new Map<string, HTMLElement>());

  const coordsById = useMemo(() => {
    const map = new Map<string, LatLng>();
    hospitals.forEach((hospital) => {
      const position = parseLatLng(hospital);
      if (position) map.set(hospital.id, position);
    });
    return map;
  }, [hospitals]);

  const types = useMemo(
    () => Array.from(new Set(hospitals.map((hospital) => hospital.type))).sort(),
    [hospitals]
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return hospitals.filter((hospital) => {
      if (type !== 'all' && hospital.type !== type) return false;
      if (emergencyOnly && !hospital.emergency_available) return false;
      if (!text) return true;
      return [hospital.name, hospital.address, hospital.phone ?? ''].some((value) =>
        value.toLowerCase().includes(text)
      );
    });
  }, [emergencyOnly, hospitals, query, type]);

  useEffect(() => {
    if (selectedId && !filtered.some((hospital) => hospital.id === selectedId)) {
      setSelectedId(null);
    }
  }, [filtered, selectedId]);

  const center = useMemo(() => {
    const positions = filtered
      .map((hospital) => coordsById.get(hospital.id))
      .filter((position): position is LatLng => position !== undefined);
    if (positions.length === 0) return defaultCenter;
    const lat = positions.reduce((sum, position) => sum + position.lat, 0) / positions.length;
    const lng = positions.reduce((sum, position) => sum + position.lng, 0) / positions.length;
    return { lat, lng };
  }, [coordsById, filtered]);

  const markers = useMemo<MapMarker[]>(
    () =>
      filtered.flatMap((hospital) => {
        const position = coordsById.get(hospital.id);
        if (!position) return [];
        return [
          {
            id: hospital.id,
            position,
            label: hospital.name,
            detail: hospital.address,
            variant: 'hospital' as const,
            selected: hospital.id === selectedId,
            popup: <HospitalPopup hospital={hospital} position={position} />
          }
        ];
      }),
    [coordsById, filtered, selectedId]
  );

  const fitTo = useMemo(
    () =>
      filtered.flatMap((hospital) => {
        const position = coordsById.get(hospital.id);
        return position ? [position] : [];
      }),
    [coordsById, filtered]
  );

  const selected = filtered.find((hospital) => hospital.id === selectedId) ?? null;
  const selectedPosition = selectedId ? coordsById.get(selectedId) ?? null : null;

  function selectHospital(id: string) {
    setSelectedId(id);
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      setMobileView('map');
    }
  }

  function handleMarkerClick(id: string) {
    setSelectedId(id);
    window.requestAnimationFrame(() => {
      itemRefs.current.get(id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 lg:hidden" role="group" aria-label="Directory view">
        <Button
          type="button"
          size="sm"
          variant={mobileView === 'list' ? 'default' : 'outline'}
          onClick={() => setMobileView('list')}
          aria-pressed={mobileView === 'list'}
        >
          List
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mobileView === 'map' ? 'default' : 'outline'}
          onClick={() => setMobileView('map')}
          aria-pressed={mobileView === 'map'}
        >
          Map
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className={cn('space-y-4', mobileView === 'list' ? 'block' : 'hidden lg:block')}>
          <div className="rounded-lg border border-navy-100 bg-white p-4">
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
                <Input
                  className="pl-9"
                  placeholder="Search hospital, area or phone"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hospital-type-filter">Hospital type</Label>
                <select
                  id="hospital-type-filter"
                  className="h-10 w-full rounded-md border border-navy-200 bg-white px-3 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy-400"
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                >
                  <option value="all">All types</option>
                  {types.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={emergencyOnly}
                  onCheckedChange={(checked) => setEmergencyOnly(checked === true)}
                />
                Emergency services available
              </label>
            </div>
          </div>

          <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">
            {filtered.length} hospital{filtered.length === 1 ? '' : 's'} found
          </p>

          <div className="space-y-3">
            {filtered.map((hospital) => {
              const isSelected = hospital.id === selectedId;
              const hasLocation = coordsById.has(hospital.id);
              return (
                <button
                  key={hospital.id}
                  type="button"
                  ref={(element) => {
                    if (element) {
                      itemRefs.current.set(hospital.id, element);
                    } else {
                      itemRefs.current.delete(hospital.id);
                    }
                  }}
                  onClick={() => selectHospital(hospital.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'w-full rounded-lg border bg-white p-4 text-left transition shadow-card',
                    isSelected ? 'border-emergency' : 'border-navy-100 hover:border-navy-300'
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-bold">{hospital.name}</h2>
                      <p className="mt-1 flex items-start gap-1.5 text-sm text-navy-500">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emergency" /> {hospital.address}
                      </p>
                    </div>
                    <Badge variant={hospital.emergency_available ? 'success' : 'secondary'}>
                      {hospital.emergency_available ? '24x7' : 'Limited'}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-navy-400">{hospital.type}</span>
                    {hospital.phone && (
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-navy">
                        <Phone className="h-4 w-4 text-emergency" /> {hospital.phone}
                      </span>
                    )}
                  </div>
                  {!hasLocation && (
                    <p className="mt-2 text-xs font-medium text-navy-400">Location not set</p>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-navy-200 bg-white p-10 text-center">
                <Building2 className="h-8 w-8 text-navy-300" />
                <p className="font-semibold">No hospitals found</p>
                <p className="text-sm text-navy-400">Try a different search or clear the filters.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery('');
                    setType('all');
                    setEmergencyOnly(false);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className={cn('space-y-3 lg:sticky lg:top-24 lg:self-start', mobileView === 'map' ? 'block' : 'hidden lg:block')}>
          <MapView
            center={center}
            zoom={filtered.length > 1 ? 12 : 14}
            markers={markers}
            fitTo={fitTo}
            focus={selectedPosition}
            focusZoom={15}
            focusMarkerId={selectedId}
            onMarkerClick={handleMarkerClick}
            className="h-[420px] lg:h-[620px]"
          />
          {selected && (
            <div className="rounded-lg border border-navy-100 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Selected hospital</p>
              <p className="mt-1 font-bold">{selected.name}</p>
              <p className="text-sm text-navy-500">{selected.address}</p>
              {selected.phone && (
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <a href={phoneHref(selected.phone)}>
                    <Phone className="h-4 w-4 text-emergency" /> Call hospital
                  </a>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
