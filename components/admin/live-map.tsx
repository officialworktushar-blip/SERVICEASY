'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { Ambulance, Building2, Clock3, MapPin, Navigation, Phone, Search, Users } from 'lucide-react';
import { MapView, type MapMarker } from '@/src/components/map/map-view';
import type { LatLng } from '@/src/lib/maps/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { responderStatusValues } from '@/lib/enums';
import { createClient } from '@/lib/supabase/client';
import type { BookingStatus, ResponderStatus } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

const statusFilterValues = ['all', ...responderStatusValues] as const;
const statusFilterSchema = z.enum(statusFilterValues);

type LiveLocation = {
  responder_id: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updated_at: string;
};

type ResponderSummary = {
  id: string;
  profile_id: string;
  status: ResponderStatus;
  approval_status: string;
  vehicle_number: string;
  category_id: string | null;
  last_seen_at: string | null;
};

type ProfileSummary = { id: string; full_name: string | null; phone: string | null };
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
  assigned_responder_id: string | null;
  pickup_address: string;
  customer_name: string;
};

export type LiveMapData = {
  responders: ResponderSummary[];
  profiles: ProfileSummary[];
  categories: CategorySummary[];
  locations: LiveLocation[];
  hospitals: HospitalSummary[];
  bookings: BookingSummary[];
};

type MapRow = {
  responder: ResponderSummary;
  location: LiveLocation;
  name: string;
  phone: string | null;
  categoryName: string | null;
  status: ResponderStatus;
  stale: boolean;
};

type Cluster = { key: string; rows: MapRow[] };

const locationRowSchema = z.object({
  responder_id: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().nullable().optional(),
  speed: z.number().nullable().optional(),
  updated_at: z.string()
});

const responderRowSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(responderStatusValues)
});

const assignResultSchema = z.object({
  ok: z.boolean().optional(),
  status: z.string().optional(),
  error: z.string().optional(),
  auditWarning: z.boolean().optional()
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
    Object.fromEntries(data.locations.map((row) => [row.responder_id, row]))
  );
  const [statuses, setStatuses] = useState<Record<string, ResponderStatus>>(() =>
    Object.fromEntries(data.responders.map((row) => [row.id, row.status]))
  );
  const [bookings, setBookings] = useState(data.bookings);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ResponderStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showHospitals, setShowHospitals] = useState(false);
  const [now, setNow] = useState(serverNow);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [assignBookingId, setAssignBookingId] = useState('');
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
        { event: '*', schema: 'public', table: 'responder_locations' },
        (payload) => {
          const parsed = locationRowSchema.safeParse(payload.new);
          if (!parsed.success) return;
          setLocations((current) => ({
            ...current,
            [parsed.data.responder_id]: {
              responder_id: parsed.data.responder_id,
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

    const responderChannel = supabase
      .channel('admin-live-map-responders')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'responders' },
        (payload) => {
          const parsed = responderRowSchema.safeParse(payload.new);
          if (!parsed.success) return;
          setStatuses((current) => ({ ...current, [parsed.data.id]: parsed.data.status }));
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(locationChannel);
      void supabase.removeChannel(responderChannel);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const responderMap = useMemo(
    () => new Map(data.responders.map((row) => [row.id, row])),
    [data.responders]
  );
  const profileMap = useMemo(
    () => new Map(data.profiles.map((row) => [row.id, row])),
    [data.profiles]
  );
  const categoryMap = useMemo(
    () => new Map(data.categories.map((row) => [row.id, row.name])),
    [data.categories]
  );

  const rows = useMemo<MapRow[]>(
    () =>
      Object.values(locations)
        .map((location) => {
          const responder = responderMap.get(location.responder_id);
          if (!responder) return null;
          const profile = profileMap.get(responder.profile_id);
          const status = statuses[responder.id] || responder.status;
          return {
            responder,
            location,
            name: profile?.full_name || 'Responder',
            phone: profile?.phone ?? null,
            categoryName: responder.category_id ? categoryMap.get(responder.category_id) || null : null,
            status,
            stale: now - Date.parse(location.updated_at) > 30000
          };
        })
        .filter((row): row is MapRow => row !== null),
    [categoryMap, locations, now, profileMap, responderMap, statuses]
  );

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const status = row.stale ? 'offline' : row.status;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (categoryFilter !== 'all' && row.responder.category_id !== categoryFilter) return false;
      if (!needle) return true;
      return [row.name, row.responder.vehicle_number, row.categoryName]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(needle));
    });
  }, [categoryFilter, query, rows, statusFilter]);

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
            label: `${cluster.rows.length} responders`,
            detail: cluster.rows.map((row) => row.responder.vehicle_number).join(', '),
            variant: 'cluster'
          };
          return marker;
        })
      : filteredRows.map((row) => ({
          id: row.responder.id,
          position: { lat: row.location.lat, lng: row.location.lng },
          label: row.name,
          detail: `${row.responder.vehicle_number} · ${row.stale ? 'Stale' : row.status}`,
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
    const responderPoints = filteredRows.map((row) => ({ lat: row.location.lat, lng: row.location.lng }));
    if (!showHospitals) {
      return responderPoints.length > 1 && responderPoints.length <= 40 ? responderPoints : undefined;
    }
    const points = [
      ...responderPoints,
      ...data.hospitals.map((hospital) => ({ lat: hospital.lat, lng: hospital.lng }))
    ];
    return points.length > 1 && points.length <= 200 ? points : undefined;
  }, [data.hospitals, filteredRows, showHospitals]);

  const selected = selectedId ? rows.find((row) => row.responder.id === selectedId) || null : null;
  const currentTrip = selected
    ? bookings.find(
        (booking) =>
          booking.assigned_responder_id === selected.responder.id &&
          activeTripStatuses.includes(booking.status)
      )
    : null;
  const assignableBookings = selected
    ? bookings.filter(
        (booking) =>
          booking.status === 'searching' &&
          (!selected.responder.category_id || booking.category_id === selected.responder.category_id)
      )
    : [];

  const assignResponder = async () => {
    if (!selected || !assignBookingId) return;
    const bookingId = z.string().uuid().safeParse(assignBookingId);
    if (!bookingId.success) {
      setNotice('Select a valid booking.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/admin/bookings/${bookingId.data}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responderId: selected.responder.id, mode: 'assign' })
      });
      const payload = assignResultSchema.safeParse(await response.json().catch(() => ({})));
      if (!mountedRef.current) return;

      if (!response.ok || !payload.success || payload.data.ok !== true) {
        setNotice(
          payload.success
            ? `Assignment failed: ${payload.data.error || payload.data.status || 'Unknown error'}`
            : 'Assignment failed.'
        );
        return;
      }

      setBookings((current) =>
        current.map((booking) =>
          booking.id === bookingId.data
            ? { ...booking, status: 'accepted', assigned_responder_id: selected.responder.id }
            : booking
        )
      );
      setStatuses((current) => ({ ...current, [selected.responder.id]: 'busy' }));
      setAssignBookingId('');
      setNotice(
        payload.data.auditWarning
          ? 'Responder assigned, but audit logging failed; ask an administrator to review this action.'
          : 'Responder assigned to booking.'
      );
    } catch {
      if (mountedRef.current) setNotice('Assignment failed.');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  const handleMarkerClick = (id: string) => {
    if (id.startsWith('cluster:')) {
      const group = clusterById.get(id);
      if (group?.[0]) setSelectedId(group[0].responder.id);
      return;
    }
    setSelectedId(id);
  };

  return (
    <div className="space-y-4">
      {notice && (
        <Alert variant="emergency">
          <AlertTitle>Live map</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle>Responder map</CardTitle>
            <CardDescription>
              {filteredRows.length} responder{filteredRows.length === 1 ? '' : 's'} on the map · updates every few seconds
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
                  placeholder="Search name or vehicle"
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
                  No responders match these filters.
                </div>
              )}
              {filteredRows.map((row) => {
                const displayStatus = row.stale ? 'offline' : row.status;
                return (
                  <button
                    key={row.responder.id}
                    type="button"
                    onClick={() => setSelectedId(row.responder.id)}
                    className={cn(
                      'w-full rounded-lg border p-3 text-left transition',
                      selectedId === row.responder.id
                        ? 'border-emergency bg-emergency-50'
                        : 'border-navy-100 bg-white hover:bg-surface'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Ambulance className="h-4 w-4 text-navy-400" />
                        {row.name}
                      </span>
                      <Badge variant={statusVariant(displayStatus)}>
                        {row.stale ? 'Stale' : displayStatus}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-navy-400">
                      {row.responder.vehicle_number} · {row.categoryName || 'Uncategorized'}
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
              <CardTitle>{selected.name}</CardTitle>
              <CardDescription>
                {selected.responder.vehicle_number} · {selected.categoryName || 'Uncategorized'}
              </CardDescription>
            </div>
            <Badge variant={statusVariant(selected.stale ? 'offline' : selected.status)}>
              {selected.stale ? 'Stale' : selected.status}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-navy-400">Phone</p>
                {selected.phone ? (
                  <a className="flex items-center gap-1 font-semibold" href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}>
                    <Phone className="h-3.5 w-3.5" />
                    {selected.phone}
                  </a>
                ) : (
                  <p className="font-semibold">Not provided</p>
                )}
              </div>
              <div>
                <p className="text-xs text-navy-400">Approval</p>
                <p className="font-semibold">{selected.responder.approval_status}</p>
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

            <div className="rounded-lg border border-navy-100 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Users className="h-4 w-4 text-navy-400" />
                Assign to booking
              </div>
              <p className="mt-1 text-xs text-navy-400">
                Only searching bookings with a matching ambulance category can be assigned.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <select
                  value={assignBookingId}
                  onChange={(event) => setAssignBookingId(event.target.value)}
                  className="h-10 flex-1 rounded-md border border-navy-200 bg-white px-3 text-sm"
                  aria-label="Booking to assign"
                >
                  <option value="">Select a searching booking</option>
                  {assignableBookings.map((booking) => (
                    <option key={booking.id} value={booking.id}>
                      {booking.tracking_token.slice(0, 8)} · {booking.customer_name} · {booking.pickup_address}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="emergency"
                  disabled={busy || !assignBookingId || selected.status !== 'available' || selected.stale}
                  onClick={assignResponder}
                >
                  Assign
                </Button>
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
