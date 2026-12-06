'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Ambulance, CheckCircle2, CircleSlash2, MapPin, Pencil, Plus, Search } from 'lucide-react';
import {
  createAmbulanceAction,
  toggleAmbulanceAction,
  updateAmbulanceAction
} from '@/app/admin/ambulances/actions';
import { MapView, LocationPicker, type PickedLocation, type MapMarker } from '@/src/components/map';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import type { Ambulance as AmbulanceRow } from '@/lib/supabase/types';
import {
  ambulanceCreateSchema,
  ambulanceUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export type CategoryOption = { id: string; name: string };
export type DriverOption = { id: string; label: string; vehicleNumber: string };

type FormState = {
  id: string;
  vehicleNumber: string;
  categoryId: string;
  responderId: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  id: '',
  vehicleNumber: '',
  categoryId: '',
  responderId: '',
  isActive: true
};

const emptyLocation: PickedLocation = { lat: null, lng: null, address: '' };
const defaultCenter = { lat: 19.076, lng: 72.8777 };

export function AmbulancesManager({
  ambulances,
  categories,
  drivers
}: {
  ambulances: AmbulanceRow[];
  categories: CategoryOption[];
  drivers: DriverOption[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [form, setForm] = useState<FormState>(emptyForm);
  const [location, setLocation] = useState<PickedLocation>(emptyLocation);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  );
  const driverNames = useMemo(
    () => new Map(drivers.map((driver) => [driver.id, driver.label])),
    [drivers]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ambulances.filter((ambulance) => {
      if (categoryFilter !== 'all' && ambulance.category_id !== categoryFilter) return false;
      if (activeFilter === 'active' && !ambulance.is_active) return false;
      if (activeFilter === 'inactive' && ambulance.is_active) return false;
      if (assignmentFilter === 'assigned' && !ambulance.responder_id) return false;
      if (assignmentFilter === 'unassigned' && ambulance.responder_id) return false;
      if (!query) return true;
      return [
        ambulance.vehicle_number,
        ambulance.station_address ?? '',
        categoryNames.get(ambulance.category_id) ?? '',
        ambulance.responder_id ? driverNames.get(ambulance.responder_id) ?? '' : ''
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [activeFilter, ambulances, assignmentFilter, categoryFilter, categoryNames, driverNames, search]);

  const mapCenter = useMemo(() => {
    if (filtered.length === 0) return defaultCenter;
    const lat = filtered.reduce((sum, item) => sum + item.station_lat, 0) / filtered.length;
    const lng = filtered.reduce((sum, item) => sum + item.station_lng, 0) / filtered.length;
    return { lat, lng };
  }, [filtered]);

  const markers = useMemo<MapMarker[]>(
    () =>
      filtered.map((ambulance) => ({
        id: ambulance.id,
        position: { lat: ambulance.station_lat, lng: ambulance.station_lng },
        label: ambulance.vehicle_number,
        detail: ambulance.station_address ?? categoryNames.get(ambulance.category_id) ?? '',
        variant: ambulance.is_active ? 'ambulance' : 'offline'
      })),
    [categoryNames, filtered]
  );

  function openCreate() {
    setForm({ ...emptyForm, categoryId: categories[0]?.id ?? '' });
    setLocation(emptyLocation);
    setError(null);
    setFieldErrors({});
    setDialogOpen(true);
  }

  function openEdit(ambulance: AmbulanceRow) {
    setForm({
      id: ambulance.id,
      vehicleNumber: ambulance.vehicle_number,
      categoryId: ambulance.category_id,
      responderId: ambulance.responder_id ?? '',
      isActive: ambulance.is_active
    });
    setLocation({
      lat: ambulance.station_lat,
      lng: ambulance.station_lng,
      address: ambulance.station_address ?? ''
    });
    setError(null);
    setFieldErrors({});
    setDialogOpen(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const payload = {
      id: form.id || undefined,
      vehicleNumber: form.vehicleNumber,
      categoryId: form.categoryId,
      responderId: form.responderId || null,
      stationAddress: location.address,
      stationLat: location.lat ?? Number.NaN,
      stationLng: location.lng ?? Number.NaN,
      isActive: form.isActive
    };
    const parsed = form.id ? ambulanceUpdateSchema.safeParse(payload) : ambulanceCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    const data = new FormData();
    data.set('id', form.id);
    data.set('vehicleNumber', form.vehicleNumber);
    data.set('categoryId', form.categoryId);
    data.set('responderId', form.responderId);
    data.set('stationAddress', location.address);
    data.set('stationLat', String(location.lat ?? ''));
    data.set('stationLng', String(location.lng ?? ''));
    data.set('isActive', form.isActive ? 'on' : 'off');

    startTransition(async () => {
      try {
        const result = form.id ? await updateAmbulanceAction(data) : await createAmbulanceAction(data);
        if (!result.ok) {
          setError(result.error || 'Could not save the ambulance.');
          setFieldErrors(result.fieldErrors || {});
          return;
        }
        setDialogOpen(false);
        setForm(emptyForm);
        setLocation(emptyLocation);
        if (result.auditWarning && result.message) setError(result.message);
        router.refresh();
      } catch {
        setError('Could not save the ambulance. Please try again.');
      }
    });
  }

  function handleToggle(ambulance: AmbulanceRow) {
    const data = new FormData();
    data.set('id', ambulance.id);
    data.set('isActive', String(!ambulance.is_active));
    startTransition(async () => {
      try {
        const result = await toggleAmbulanceAction(data);
        if (!result.ok) setError(result.error || 'Could not update the ambulance.');
        else {
          if (result.auditWarning && result.message) setError(result.message);
          router.refresh();
        }
      } catch {
        setError('Could not update the ambulance. Please try again.');
      }
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ambulances"
        description="Manage the fleet, assigned drivers and exact station locations."
        action={
          <Button variant="emergency" onClick={openCreate} disabled={categories.length === 0}>
            <Plus className="h-4 w-4" /> Add ambulance
          </Button>
        }
      />

      {error && !dialogOpen && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
            <Input
              className="pl-9"
              placeholder="Search vehicle, area or driver"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger aria-label="Filter by category">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Select value={activeFilter} onValueChange={setActiveFilter}>
              <SelectTrigger aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Disabled</SelectItem>
              </SelectContent>
            </Select>
            <Select value={assignmentFilter} onValueChange={setAssignmentFilter}>
              <SelectTrigger aria-label="Filter by assignment">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any driver</SelectItem>
                <SelectItem value="assigned">Assigned</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-navy-100 bg-white">
        <div className="border-b border-navy-100 p-3">
          <MapView
            center={mapCenter}
            zoom={filtered.length > 1 ? 12 : 14}
            markers={markers}
            fitTo={filtered.map((item) => ({ lat: item.station_lat, lng: item.station_lng }))}
            className="h-56 border-0"
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vehicle</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Driver</TableHead>
              <TableHead>Station</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((ambulance) => (
              <TableRow key={ambulance.id}>
                <TableCell className="font-semibold">{ambulance.vehicle_number}</TableCell>
                <TableCell>{categoryNames.get(ambulance.category_id) || '—'}</TableCell>
                <TableCell>
                  {ambulance.responder_id ? driverNames.get(ambulance.responder_id) || 'Assigned' : 'Unassigned'}
                </TableCell>
                <TableCell>
                  <span className="block max-w-xs truncate text-xs text-navy-500">
                    {ambulance.station_address || `${ambulance.station_lat}, ${ambulance.station_lng}`}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant={ambulance.is_active ? 'success' : 'secondary'}>
                    {ambulance.is_active ? 'Active' : 'Disabled'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(ambulance)} aria-label="Edit ambulance">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleToggle(ambulance)}
                      disabled={pending}
                      aria-label={ambulance.is_active ? 'Disable ambulance' : 'Enable ambulance'}
                    >
                      {ambulance.is_active ? (
                        <CircleSlash2 className="h-4 w-4 text-emergency" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {filtered.length === 0 && (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-navy-400">
            <Ambulance className="h-5 w-5" /> No ambulances match these filters.
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit ambulance' : 'Add ambulance'}</DialogTitle>
            <DialogDescription>Assign a category and approved driver, then pin the exact station location.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vehicle-number">Vehicle number</Label>
                <Input
                  id="vehicle-number"
                  value={form.vehicleNumber}
                  onChange={(event) => setForm((current) => ({ ...current, vehicleNumber: event.target.value }))}
                />
                {fieldErrors.vehicleNumber && <p className="text-xs text-emergency-700">{fieldErrors.vehicleNumber}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="ambulance-category">Category</Label>
                <Select
                  value={form.categoryId}
                  onValueChange={(value) => setForm((current) => ({ ...current, categoryId: value }))}
                >
                  <SelectTrigger id="ambulance-category">
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.categoryId && <p className="text-xs text-emergency-700">{fieldErrors.categoryId}</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ambulance-driver">Driver</Label>
              <Select
                value={form.responderId || 'unassigned'}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, responderId: value === 'unassigned' ? '' : value }))
                }
              >
                <SelectTrigger id="ambulance-driver">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {drivers.map((driver) => (
                    <SelectItem key={driver.id} value={driver.id}>
                      {driver.label} · {driver.vehicleNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.responderId && <p className="text-xs text-emergency-700">{fieldErrors.responderId}</p>}
            </div>
            <div className="space-y-2">
              <Label>Station location</Label>
              <LocationPicker value={location} onChange={setLocation} />
              {(fieldErrors.stationAddress || fieldErrors.stationLat || fieldErrors.stationLng) && (
                <p className="text-xs text-emergency-700">
                  {fieldErrors.stationAddress || fieldErrors.stationLat || fieldErrors.stationLng}
                </p>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={(checked) => setForm((current) => ({ ...current, isActive: checked === true }))}
              />
              Active and available for dispatch
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending || categories.length === 0}>
                {pending ? 'Saving…' : 'Save ambulance'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {filtered.length === 0 && markers.length === 0 && (
        <p className="flex items-center gap-1.5 text-xs text-navy-400">
          <MapPin className="h-3.5 w-3.5" /> Add an ambulance to see fleet stations on the map.
        </p>
      )}
    </div>
  );
}
