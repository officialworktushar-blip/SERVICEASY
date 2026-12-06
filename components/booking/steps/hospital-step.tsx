'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, MapPin, Search } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { parseLatLng } from '@/lib/maps/coords';
import { LocationPicker, MapView, type MapMarker, type PickedLocation } from '@/src/components/map';
import { nearbySchema, type NearbyHospital } from '../types';
import { StepActions } from '../step-actions';

const defaultCenter = { lat: 19.076, lng: 72.8777 };

export function HospitalStep({
  pickup,
  selectedHospitalId,
  manualDestination,
  onSelectHospital,
  onManualChange,
  onNext,
  onBack
}: {
  pickup: PickedLocation;
  selectedHospitalId: string | null;
  manualDestination: PickedLocation;
  onSelectHospital: (hospital: NearbyHospital | null, manual: PickedLocation) => void;
  onManualChange: (value: PickedLocation) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const [search, setSearch] = useState('');
  const [hospitals, setHospitals] = useState<NearbyHospital[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(manualDestination.lat !== null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function loadHospitals() {
      const lat = pickup.lat;
      const lng = pickup.lng;
      if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        if (active) {
          setHospitals([]);
          setError(null);
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const { data, error: rpcError } = await supabase.rpc('get_hospitals_near', {
          p_lat: lat,
          p_lng: lng,
          p_limit: 100
        });
        if (!active) return;
        if (rpcError) {
          console.error('Nearby hospitals RPC failed', {
            step: 'get_hospitals_near',
            message: rpcError.message,
            code: rpcError.code,
            details: rpcError.details,
            hint: rpcError.hint
          });
          setError('Nearby hospitals could not be loaded. You can enter an address manually.');
          return;
        }
        const parsed = nearbySchema.safeParse(data ?? []);
        if (!parsed.success) {
          console.error('Nearby hospitals payload failed validation', parsed.error.issues);
          setError('Nearby hospitals could not be loaded. You can enter an address manually.');
        } else {
          setHospitals(parsed.data);
        }
      } catch (loadError) {
        if (!active) return;
        console.error('Nearby hospitals load failed', loadError);
        setError('Nearby hospitals could not be loaded. You can enter an address manually.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadHospitals();
    return () => {
      active = false;
    };
  }, [pickup.lat, pickup.lng]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return hospitals;
    return hospitals.filter((hospital) =>
      [hospital.name, hospital.address, hospital.type].some((value) => value.toLowerCase().includes(query))
    );
  }, [hospitals, search]);

  const pickupPosition =
    pickup.lat !== null && pickup.lng !== null ? { lat: pickup.lat, lng: pickup.lng } : defaultCenter;

  const markers: MapMarker[] = [
    { id: 'pickup', position: pickupPosition, label: 'Pickup', variant: 'pickup' },
    ...filtered.slice(0, 30).flatMap((hospital) => {
      const position = parseLatLng(hospital);
      if (!position) return [];
      return [
        {
          id: hospital.id,
          position,
          label: hospital.name,
          detail: `${hospital.distance_km} km away`,
          variant: 'hospital' as const,
          selected: hospital.id === selectedHospitalId
        }
      ];
    })
  ];

  if (manualMode && manualDestination.lat !== null && manualDestination.lng !== null) {
    const position = parseLatLng(manualDestination);
    if (position) {
      markers.push({
        id: 'manual-destination',
        position,
        label: 'Selected destination',
        variant: 'hospital',
        selected: true
      });
    }
  }

  const selectedHospital = hospitals.find((hospital) => hospital.id === selectedHospitalId) ?? null;
  const focusPosition = selectedHospital
    ? parseLatLng(selectedHospital)
    : manualMode
      ? parseLatLng(manualDestination)
      : null;

  const ready = selectedHospitalId
    ? true
    : manualDestination.lat !== null &&
      manualDestination.lng !== null &&
      manualDestination.address.trim().length >= 5;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-emergency" /> Where are we taking the patient?
        </CardTitle>
        <CardDescription>Nearby hospitals are sorted by distance from your pickup pin.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <MapView
          center={pickupPosition}
          markers={markers}
          fitTo={[pickupPosition, ...filtered.slice(0, 8).flatMap((hospital) => {
            const position = parseLatLng(hospital);
            return position ? [position] : [];
          })]}
          focus={focusPosition}
          focusZoom={15}
          focusMarkerId={selectedHospitalId ?? (manualMode ? 'manual-destination' : null)}
          className="h-64"
        />

        {!manualMode ? (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
              <Input
                className="pl-9"
                placeholder="Search hospital name, area or type"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-navy-100">
              {loading && <p className="p-6 text-center text-sm text-navy-400">Finding nearby hospitals…</p>}
              {!loading && filtered.length === 0 && (
                <p className="p-6 text-center text-sm text-navy-400">No hospitals matched. Try manual entry.</p>
              )}
              {filtered.map((hospital) => {
                const active = hospital.id === selectedHospitalId;
                return (
                  <button
                    key={hospital.id}
                    type="button"
                    onClick={() => onSelectHospital(hospital, { lat: null, lng: null, address: '' })}
                    className={cn(
                      'flex w-full items-start justify-between gap-3 border-b border-navy-50 p-4 text-left last:border-0',
                      active ? 'bg-emergency-50' : 'bg-white hover:bg-surface'
                    )}
                  >
                    <span>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{hospital.name}</span>
                        {hospital.emergency_available && <Badge variant="emergency">Emergency</Badge>}
                      </span>
                      <span className="mt-1 block text-xs text-navy-400">{hospital.address}</span>
                      <span className="mt-1 block text-xs font-medium text-navy-500">
                        {hospital.distance_km} km · {hospital.type}
                      </span>
                    </span>
                    {active && <Badge variant="success">Selected</Badge>}
                  </button>
                );
              })}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setManualMode(true);
                onSelectHospital(null, { lat: null, lng: null, address: '' });
              }}
            >
              <MapPin className="h-4 w-4" /> Other hospital – enter manually
            </Button>
          </>
        ) : (
          <div className="rounded-lg border border-navy-100 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">Manual destination</h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setManualMode(false);
                  onSelectHospital(null, { lat: null, lng: null, address: '' });
                }}
              >
                Choose from list
              </Button>
            </div>
            <p className="mt-1 text-xs text-navy-400">Search the address or drag the pin to the hospital entrance.</p>
            <div className="mt-3">
              <LocationPicker value={manualDestination} onChange={onManualChange} />
            </div>
          </div>
        )}

        <StepActions onBack={onBack} onNext={onNext} disabled={!ready} />
      </CardContent>
    </Card>
  );
}
