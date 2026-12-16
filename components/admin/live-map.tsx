'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { Ambulance, Building2, Clock3, MapPin, Navigation, Search } from 'lucide-react';
import { MapView, type MapMarker } from '@/src/components/map/map-view';
import type { LatLng } from '@/src/lib/maps/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { responderStatusValues } from '@/lib/enums';
import { createClient } from '@/lib/supabase/client';
import type { BookingStatus, ResponderStatus } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

const statusFilterValues = ['all', ...responderStatusValues] as const;
const statusFilterSchema = z.enum(statusFilterValues);

type LiveLocation = {
  ambulance_id: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updated_at: string;
};

type AmbulanceSummary = {
  id: string;
  vehicle_number: string;
  model: string | null;
  availability: ResponderStatus;
  category_id: string | null;
  vendor_id: string | null;
  driver_name: string | null;
  verification_status: string;
  is_active: boolean;
};

type VendorSummary = { id: string; business_name: string | null };
type CategorySummary = { id: string; name: string };

type HospitalSummary = {
  id: string;
  name: string;
  address: string;
  type: string;
  emergency_available: boolean;
  lat: number;
  lng: number;
};

type BookingSummary = {
  id: string;
  tracking_token: string;
  status: BookingStatus;
  category_id: string;
  assigned_ambulance_id: string | null;
  pickup_address: string;
  customer_name: string;
};

export type LiveMapData = {
  ambulances: AmbulanceSummary[];
  vendors: VendorSummary[];
  categories: CategorySummary[];
  locations: LiveLocation[];
  hospitals: HospitalSummary[];
  bookings: BookingSummary[];
};

type MapRow = {
  ambulance: AmbulanceSummary;
  location: LiveLocation;
  vendorName: string | null;
  categoryName: string | null;
  status: ResponderStatus;
  stale: boolean;
};

type Cluster = { key: string; rows: MapRow[] };

const locationRowSchema = z.object({
  ambulance_id: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().nullable().optional(),
  speed: z.number().nullable().optional(),
  updated_at: z.string()
});

const ambulanceRowSchema = z.object({
  id: z.string().uuid(),
  availability: z.enum(responderStatusValues)
});

const activeTripStatuses: BookingStatus[] = ['accepted', 'on_the_way', 'arrived', 'picked_up'];

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata'
});

function formatDate(value: string | null) {
  return value ? dateFormatter.format(new Date(value)) : 'Never';
}

function statusVariant(status: ResponderStatus): 'success' | 'warning' | 'secondary' {
  if (status === 'available') return 'success';
  if (status === 'busy') return 'warning';
  return 'secondary';
}

function makeClusters(rows: MapRow[]): Cluster[] {
  const groups = new Map<string, MapRow[]>();
  const gridSize = 0.08;

  rows.forEach((row) => {
    const key = `${Math.round(row.location.lat / gridSize)}:${Math.round(row.location.lng / gridSize)}`;
    const group = groups.get(key) || [];
    group.push(row);
    groups.set(key, group);
  });

  return Array.from(groups, ([key, group]) => ({ key, rows: group }));
}

export function AdminLiveMap({ data, serverNow }: { data: LiveMapData; serverNow: number }) {
  const [locations, setLocations] = useState<Record<string, LiveLocation>>(() =>
    Object.fromEntries(data.locations.map((row) => [row.ambulance_id, row]))
  );
  const [availabilities, setAvailabilities] = useState<Record<string, ResponderStatus>>(() =>
    Object.fromEntries(data.ambulances.map((row) => [row.id, row.availability]))
  );
  const [bookings, setBookings] = useState(data.bookings);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ResponderStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [showHospitals, setShowHospitals] = useState(false);
  const [now, setNow] = useState(serverNow);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const locationChannel = supabase
      .channel('admin-live-map-locations')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ambulance_locations' },
        (payload) => {
          const parsed = locationRowSchema.safeParse(payload.new);
          if (!parsed.success) return;
          setLocations((current) => ({
            ...current,
            [parsed.data.ambulance_id]: {
              ambulance_id: parsed.data.ambulance_id,
              lat: parsed.data.lat,
              lng: parsed.data.lng,
              heading: parsed.data.heading ?? null,
              speed: parsed.data.speed ?? null,
              updated_at: parsed.data.updated_at
            }
          }));
        }
      )
      .subscribe();

    const ambulanceChannel = supabase
      .channel('admin-live-map-ambulances')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'ambulances' },
        (payload) => {
          const parsed = ambulanceRowSchema.safeParse(payload.new);
          if (!parsed.success) return;
          setAvailabilities((current) => ({ ...current, [parsed.data.id]: parsed.data.availability }));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(locationChannel);
      void supabase.removeChannel(ambulanceChannel);
    };
  }, []);

  const ambulanceMap = useMemo(
    () => new Map(data.ambulances.map((row) => [row.id, row])),
    [data.ambulances]
  );
  const vendorMap = useMemo(
    () => new Map(data.vendors.map((row) => [row.id, row.business_name])),
    [data.vendors]
  );
  const categoryMap = useMemo(
    () => new Map(data.categories.map((row) => [row.id, row.name])),
    [data.categories]
  );

  const rows = useMemo<MapRow[]>(
    () =>
      Object.values(locations)
        .map((location) => {
          const ambulance = ambulanceMap.get(location.ambulance_id);
          if (!ambulance) return null;
          const status = availabilities[ambulance.id] || ambulance.availability;
          return {
            ambulance,
            location,
            vendorName: ambulance.vendor_id ? vendorMap.get(ambulance.vendor_id) ?? null : null,
            categoryName: ambulance.category_id ? categoryMap.get(ambulance.category_id) || null : null,
            status,
            stale: now - Date.parse(location.updated_at) > 30000
          };
        })
        .filter((row): row is MapRow => row !== null),
    [ambulanceMap, availabilities, categoryMap, locations, now, vendorMap]
  );

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const status = row.stale ? 'offline' : row.status;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (categoryFilter !== 'all' && row.ambulance.category_id !== categoryFilter) return false;
      if (vendorFilter === 'none' && row.ambulance.vendor_id) return false;
      if (vendorFilter !== 'all' && vendorFilter !== 'none' && row.ambulance.vendor_id !== vendorFilter) {
        return false;
      }
      if (!needle) return true;
      return [row.vendorName, row.ambulance.vehicle_number, row.ambulance.driver_name, row.categoryName]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(needle));
    });
  }, [categoryFilter, query, rows, statusFilter, vendorFilter]);

  const clusters = useMemo(() => makeClusters(filteredRows), [filteredRows]);
  const useClusters = filteredRows.length > 24;
  const clusterById = useMemo(
    () => new Map(clusters.map((cluster) => [`cluster:${cluster.key}`, cluster.rows])),
    [clusters]
  );

  const hospitalCenter = useMemo(() => {
    if (data.hospitals.length === 0) return null;
    const lat = data.hospitals.reduce((sum, hospital) => sum + hospital.lat, 0) / data.hospitals.length;
    const lng = data.hospitals.reduce((sum, hospital) => sum + hospital.lng, 0) / data.hospitals.length;
    return { lat, lng };
  }, [data.hospitals]);

  const center: LatLng = filteredRows[0]
    ? { lat: filteredRows[0].location.lat, lng: filteredRows[0].location.lng }
    : showHospitals && hospitalCenter
      ? hospitalCenter
      : { lat: 19.076, lng: 72.8777 };

  const markers = useMemo<MapMarker[]>(() => {
    const values: MapMarker[] = useClusters
      ? clusters.map((cluster) => {
          const latest = cluster.rows.reduce((a, row) =>
            Date.parse(row.location.updated_at) > Date.parse(a.location.updated_at) ? row : a
          );
          const marker: MapMarker = {
            id: `cluster:${cluster.key}`,
            position: { lat: latest.location.lat, lng: latest.location.lng },
            label: `${cluster.rows.length} ambulances`,
            detail: cluster.rows.map((row) => row.ambulance.vehicle_number).join(', '),
            variant: 'cluster'
          };
          return marker;
        })
      : filteredRows.map((row) => ({
          id: row.ambulance.id,
          position: { lat: row.location.lat, lng: row.location.lng },
          label: row.vendorName || row.ambulance.vehicle_number,
          detail: `${row.ambulance.vehicle_number} · ${row.stale ? 'Stale' : row.status}`,
          variant: row.stale ? 'offline' : row.status === 'available' ? 'available' : row.status === 'busy' ? 'busy' : 'offline',
          heading: row.location.heading
        }));

    if (showHospitals) {
      data.hospitals.forEach((hospital) => {
        values.push({
          id: `hospital:${hospital.id}`,
          position: { lat: hospital.lat, lng: hospital.lng },
          label: hospital.name,
          detail: hospital.address,
          variant: 'hospital'
        });
      });
    }

    return values;
  }, [clusters, data.hospitals, filteredRows, showHospitals, useClusters]);

  const fitPoints = useMemo(() => {
    const ambulancePoints = filteredRows.map((row) => ({ lat: row.location.lat, lng: row.location.lng }));
    if (!showHospitals) {
      return ambulancePoints.length > 1 && ambulancePoints.length <= 40 ? ambulancePoints : undefined;
    }
    const points = [
      ...ambulancePoints,
      ...data.hospitals.map((hospital) => ({ lat: hospital.lat, lng: hospital.lng }))
    ];
    return points.length > 1 && points.length <= 200 ? points : undefined;
  }, [data.hospitals, filteredRows, showHospitals]);

  const selected = selectedId ? rows.find((row) => row.ambulance.id === selectedId) || null : null;
  const currentTrip = selected
    ? bookings.find(
        (booking) =>
          booking.assigned_ambulance_id === selected.ambulance.id &&
          activeTripStatuses.includes(booking.status)
      )
    : null;

  const handleMarkerClick = (id: string) => {
    if (id.startsWith('cluster:')) {
      const group = clusterById.get(id);
      if (group?.[0]) setSelectedId(group[0].ambulance.id);
      return;
    }
    setSelectedId(id);
  };

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle>Ambulance map</CardTitle>
            <CardDescription>
              {filteredRows.length} ambulance{filteredRows.length === 1 ? '' : 's'} on the map · updates every few seconds
            </CardDescription>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={showHospitals}
              onChange={(event) => setShowHospitals(event.target.checked)}
              className="h-4 w-4 rounded border-navy-200"
            />
            <Building2 className="h-4 w-4 text-navy-400" />
            Show hospitals
          </label>
        </CardHeader>
        <CardContent className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="h-[520px] overflow-hidden rounded-lg border border-navy-100">
            <MapView
              center={center}
              markers={markers}
              onMarkerClick={handleMarkerClick}
              fitTo={fitPoints}
              className="h-full rounded-none border-0"
            />
          </div>

          <div className="flex min-h-0 flex-col gap-3">
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search vendor, vehicle or driver"
                  className="pl-9"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={statusFilter}
                  onChange={(event) => {
                    const parsed = statusFilterSchema.safeParse(event.target.value);
                    if (parsed.success) setStatusFilter(parsed.data);
                  }}
                  className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
                  aria-label="Filter by status"
                >
                  <option value="all">All statuses</option>
                  <option value="available">Available</option>
                  <option value="busy">On a trip</option>
                  <option value="offline">Offline / stale</option>
                </select>
                <select
                  value={vendorFilter}
                  onChange={(event) => setVendorFilter(event.target.value)}
                  className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
                  aria-label="Filter by vendor"
                >
                  <option value="all">All vendors</option>
                  <option value="none">No vendor</option>
                  {data.vendors.map((vendor) => (
                    <option key={vendor.id} value={vendor.id}>
                      {vendor.business_name || 'Vendor'}
                    </option>
                  ))}
                </select>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
                  aria-label="Filter by category"
                >
                  <option value="all">All categories</option>
                  {data.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredRows.length === 0 && (
                <div className="rounded-lg border border-dashed border-navy-200 p-6 text-center text-sm text-navy-400">
                  No ambulances match these filters.
                </div>
              )}
              {filteredRows.map((row) => {
                const displayStatus = row.stale ? 'offline' : row.status;
                return (
                  <button
                    key={row.ambulance.id}
                    type="button"
                    onClick={() => setSelectedId(row.ambulance.id)}
                    className={cn(
                      'w-full rounded-lg border p-3 text-left transition',
                      selectedId === row.ambulance.id
                        ? 'border-emergency bg-emergency-50'
                        : 'border-navy-100 bg-white hover:bg-surface'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Ambulance className="h-4 w-4 text-navy-400" />
                        {row.vendorName || row.ambulance.vehicle_number}
                      </span>
                      <Badge variant={statusVariant(displayStatus)}>
                        {row.stale ? 'Stale' : displayStatus}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-navy-400">
                      {row.ambulance.vehicle_number}
                      {row.ambulance.model ? ` · ${row.ambulance.model}` : ''} ·{' '}
                      {row.categoryName || 'Uncategorized'}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-navy-400">
                      <Clock3 className="h-3 w-3" />
                      {formatDate(row.location.updated_at)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {selected && (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>{selected.vendorName || selected.ambulance.vehicle_number}</CardTitle>
              <CardDescription>
                {selected.ambulance.vehicle_number}
                {selected.ambulance.model ? ` · ${selected.ambulance.model}` : ''} ·{' '}
                {selected.categoryName || 'Uncategorized'}
              </CardDescription>
            </div>
            <Badge variant={statusVariant(selected.stale ? 'offline' : selected.status)}>
              {selected.stale ? 'Stale' : selected.status}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-navy-400">Driver</p>
                <p className="font-semibold">{selected.ambulance.driver_name || 'Not assigned'}</p>
              </div>
              <div>
                <p className="text-xs text-navy-400">Verification</p>
                <p className="font-semibold">
                  {selected.ambulance.is_active ? selected.ambulance.verification_status : 'inactive'}
                </p>
              </div>
              <div>
                <p className="text-xs text-navy-400">Last location</p>
                <p className="font-semibold">{formatDate(selected.location.updated_at)}</p>
              </div>
              <div>
                <p className="text-xs text-navy-400">Current trip</p>
                {currentTrip ? (
                  <Link className="flex items-center gap-1 font-semibold text-emergency" href={`/admin/bookings/${currentTrip.id}`}>
                    <Navigation className="h-3.5 w-3.5" />
                    {currentTrip.customer_name}
                  </Link>
                ) : (
                  <p className="font-semibold">No active trip</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-4 text-xs text-navy-400">
        <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> OpenStreetMap</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Available</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> On a trip</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Offline or stale</span>
      </div>
    </div>
  );
}
