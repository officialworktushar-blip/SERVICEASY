'use client';

import { useMemo, useState } from 'react';
import { Building2, MapPin, Phone, Search } from 'lucide-react';
import { MapView } from '@/src/components/map';
import type { MapMarker } from '@/src/components/map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Hospital } from '@/lib/supabase/types';

const defaultCenter = { lat: 19.076, lng: 72.8777 };

function phoneHref(phone: string) {
  const match = phone.match(/\+?\d[\d\s().-]{7,}\d/);
  return match ? `tel:${match[0].replace(/[^\d+]/g, '')}` : '#';
}

export function HospitalsDirectory({ hospitals }: { hospitals: Hospital[] }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  const center = useMemo(() => {
    if (filtered.length === 0) return defaultCenter;
    const lat = filtered.reduce((sum, hospital) => sum + hospital.lat, 0) / filtered.length;
    const lng = filtered.reduce((sum, hospital) => sum + hospital.lng, 0) / filtered.length;
    return { lat, lng };
  }, [filtered]);

  const markers = useMemo<MapMarker[]>(
    () =>
      filtered.map((hospital) => ({
        id: hospital.id,
        position: { lat: hospital.lat, lng: hospital.lng },
        label: hospital.name,
        detail: hospital.address,
        variant: 'hospital'
      })),
    [filtered]
  );

  const selected = filtered.find((hospital) => hospital.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <div className="space-y-4">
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
          {filtered.map((hospital) => (
            <button
              key={hospital.id}
              type="button"
              onClick={() => setSelectedId(hospital.id)}
              className={`w-full rounded-lg border bg-white p-4 text-left transition shadow-card ${
                selected?.id === hospital.id ? 'border-emergency' : 'border-navy-100 hover:border-navy-300'
              }`}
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
            </button>
          ))}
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

      <div className="space-y-3 lg:sticky lg:top-24 lg:self-start">
        <MapView
          center={center}
          zoom={filtered.length > 1 ? 12 : 14}
          markers={markers}
          fitTo={filtered.map((hospital) => ({ lat: hospital.lat, lng: hospital.lng }))}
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
  );
}
