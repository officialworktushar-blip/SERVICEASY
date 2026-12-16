'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Ambulance,
  CheckCircle2,
  CircleSlash2,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldAlert
} from 'lucide-react';
import {
  createAmbulanceAction,
  getAmbulanceDocumentUrlAction,
  toggleAmbulanceAction,
  updateAmbulanceAction,
  verifyAmbulanceAction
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { errorFieldValue } from '@/lib/error-fields';
import { approvalStatusValues, responderStatusValues } from '@/lib/enums';
import type { Ambulance as AmbulanceRow } from '@/lib/supabase/types';
import {
  parseVendorAmbulanceDocuments,
  vendorAmbulanceDocumentLabels,
  type VendorAmbulanceDocumentType
} from '@/lib/vendor-documents';
import {
  adminAmbulanceCreateSchema,
  adminAmbulanceUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';
import { titleCase } from '@/lib/utils';

export type CategoryOption = { id: string; name: string };
export type DriverOption = { id: string; label: string; vehicleNumber: string };
export type VendorOption = { id: string; businessName: string };

type FormState = {
  id: string;
  vehicleNumber: string;
  categoryId: string;
  responderId: string;
  vendorId: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  id: '',
  vehicleNumber: '',
  categoryId: '',
  responderId: '',
  vendorId: '',
  isActive: true
};

const emptyLocation: PickedLocation = { lat: null, lng: null, address: '' };
const defaultCenter = { lat: 19.076, lng: 72.8777 };

function verificationVariant(status: AmbulanceRow['verification_status']) {
  if (status === 'approved') return 'success' as const;
  if (status === 'pending') return 'warning' as const;
  if (status === 'rejected') return 'emergency' as const;
  return 'secondary' as const;
}

export function AmbulancesManager({
  ambulances,
  categories,
  drivers,
  vendors
}: {
  ambulances: AmbulanceRow[];
  categories: CategoryOption[];
  drivers: DriverOption[];
  vendors: VendorOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('all');
  const [form, setForm] = useState<FormState>(emptyForm);
  const [location, setLocation] = useState<PickedLocation>(emptyLocation);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<AmbulanceRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  );
  const driverNames = useMemo(
    () => new Map(drivers.map((driver) => [driver.id, driver.label])),
    [drivers]
  );
  const vendorNames = useMemo(
    () => new Map(vendors.map((vendor) => [vendor.id, vendor.businessName])),
    [vendors]
  );
  const documentIndex = useMemo(
    () =>
      new Map(
        ambulances.map((ambulance) => [
          ambulance.id,
          parseVendorAmbulanceDocuments(ambulance.documents)
        ])
      ),
    [ambulances]
  );

  const pendingVerifications = useMemo(
    () => ambulances.filter((ambulance) => ambulance.verification_status === 'pending').length,
    [ambulances]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ambulances.filter((ambulance) => {
      if (vendorFilter === 'none' && ambulance.vendor_id) return false;
      if (vendorFilter !== 'all' && vendorFilter !== 'none' && ambulance.vendor_id !== vendorFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && ambulance.category_id !== categoryFilter) return false;
      if (verificationFilter !== 'all' && ambulance.verification_status !== verificationFilter) return false;
      if (availabilityFilter !== 'all' && ambulance.availability !== availabilityFilter) return false;
      if (!query) return true;
      const vendorName = ambulance.vendor_id ? vendorNames.get(ambulance.vendor_id) ?? '' : '';
      return [
        ambulance.vehicle_number,
        ambulance.station_address ?? '',
        categoryNames.get(ambulance.category_id) ?? '',
        ambulance.responder_id ? driverNames.get(ambulance.responder_id) ?? '' : '',
        vendorName,
        ambulance.driver_name ?? ''
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [
    ambulances,
    availabilityFilter,
    categoryFilter,
    categoryNames,
    driverNames,
    search,
    verificationFilter,
    vendorFilter,
    vendorNames
  ]);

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
        detail:
          ambulance.vendor_id && vendorNames.get(ambulance.vendor_id)
            ? `${vendorNames.get(ambulance.vendor_id)} · ${ambulance.station_address ?? ''}`
            : (ambulance.station_address ?? categoryNames.get(ambulance.category_id) ?? ''),
        variant: ambulance.is_active ? 'ambulance' : 'offline'
      })),
    [categoryNames, filtered, vendorNames]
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
      vendorId: ambulance.vendor_id ?? '',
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
      vendorId: form.vendorId || null,
      stationAddress: location.address,
      stationLat: location.lat ?? Number.NaN,
      stationLng: location.lng ?? Number.NaN,
      isActive: form.isActive
    };
    const parsed = form.id
      ? adminAmbulanceUpdateSchema.safeParse(payload)
      : adminAmbulanceCreateSchema.safeParse(payload);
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
    data.set('vendorId', form.vendorId);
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
      } catch (err) {
        console.error('[admin/ambulances] save failed', {
          step: 'client',
          id: form.id || null,
          message: err instanceof Error ? err.message : String(err),
          code: errorFieldValue(err, 'code'),
          details: errorFieldValue(err, 'details'),
          hint: errorFieldValue(err, 'hint')
        });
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
      } catch (err) {
        console.error('[admin/ambulances] toggle failed', {
          step: 'client',
          id: ambulance.id,
          message: err instanceof Error ? err.message : String(err)
        });
        setError('Could not update the ambulance. Please try again.');
      }
    });
  }

  function handleVerify(ambulance: AmbulanceRow, decision: 'approve' | 'reject', reason?: string) {
    const key = `verify:${ambulance.id}:${decision}`;
    setPendingKey(key);
    setError(null);

    startTransition(async () => {
      try {
        const result = await verifyAmbulanceAction({ id: ambulance.id, decision, reason });
        if (!result.ok) {
          setError(result.error || 'Could not update verification.');
          toast({ title: 'Action failed', description: result.error || 'Could not update verification.', variant: 'error' });
          return;
        }
        if (result.auditWarning && result.message) setError(result.message);
        toast({
          title: 'Verification updated',
          description: result.message,
          variant: result.auditWarning ? 'default' : 'success'
        });
        setRejectTarget(null);
        setRejectReason('');
        router.refresh();
      } catch (err) {
        console.error('[admin/ambulances] verify failed', {
          step: 'client',
          id: ambulance.id,
          message: err instanceof Error ? err.message : String(err),
          code: errorFieldValue(err, 'code'),
          details: errorFieldValue(err, 'details'),
          hint: errorFieldValue(err, 'hint')
        });
        setError('Could not update verification. Please try again.');
      } finally {
        setPendingKey(null);
      }
    });
  }

  function openDocument(ambulance: AmbulanceRow, documentType: VendorAmbulanceDocumentType) {
    const key = `doc:${ambulance.id}:${documentType}`;
    setPendingKey(key);
    startTransition(async () => {
      try {
        const result = await getAmbulanceDocumentUrlAction({ id: ambulance.id, documentType });
        if (!result.ok) {
          toast({ title: 'Could not open document', description: result.message, variant: 'error' });
          return;
        }
        window.open(result.url, '_blank', 'noopener,noreferrer');
      } catch (err) {
        console.error('[admin/ambulances] document url failed', {
          step: 'client',
          id: ambulance.id,
          documentType,
          message: err instanceof Error ? err.message : String(err)
        });
        toast({ title: 'Could not open document', description: 'Please try again.', variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  function submitReject() {
    if (!rejectTarget) return;
    const value = rejectReason.trim();
    if (value.length < 3) {
      toast({ title: 'Action failed', description: 'Enter a rejection reason', variant: 'error' });
      return;
    }
    const ambulance = rejectTarget;
    handleVerify(ambulance, 'reject', value);
  }

  const documentTypes: VendorAmbulanceDocumentType[] = ['rc', 'permit'];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ambulances"
        description="Manage the fleet, vendor ownership, verification and exact station locations."
        action={
          <div className="flex items-center gap-2">
            {pendingVerifications > 0 && (
              <Badge variant="warning">
                <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                {pendingVerifications} pending verification
              </Badge>
            )}
            <Button variant="emergency" onClick={openCreate} disabled={categories.length === 0}>
              <Plus className="h-4 w-4" /> Add ambulance
            </Button>
          </div>
        }
      />

      {error && !dialogOpen && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white p-4">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <div className="relative md:col-span-2 xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
            <Input
              className="pl-9"
              placeholder="Search vehicle, vendor, area or driver"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <Select value={vendorFilter} onValueChange={setVendorFilter}>
            <SelectTrigger aria-label="Filter by vendor">
              <SelectValue placeholder="All vendors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All vendors</SelectItem>
              <SelectItem value="none">No vendor</SelectItem>
              {vendors.map((vendor) => (
                <SelectItem key={vendor.id} value={vendor.id}>
                  {vendor.businessName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <Select value={verificationFilter} onValueChange={setVerificationFilter}>
            <SelectTrigger aria-label="Filter by verification">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any verification</SelectItem>
              {approvalStatusValues.map((status) => (
                <SelectItem key={status} value={status}>
                  {titleCase(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={availabilityFilter} onValueChange={setAvailabilityFilter}>
            <SelectTrigger aria-label="Filter by availability">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any availability</SelectItem>
              {responderStatusValues.map((status) => (
                <SelectItem key={status} value={status}>
                  {titleCase(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
              <TableHead>Vendor</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Driver</TableHead>
              <TableHead>Verification</TableHead>
              <TableHead>Availability</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((ambulance) => {
              const documents = documentIndex.get(ambulance.id);
              const vendorName = ambulance.vendor_id
                ? vendorNames.get(ambulance.vendor_id) ?? 'Unknown vendor'
                : 'No vendor';
              return (
                <TableRow key={ambulance.id}>
                  <TableCell className="font-semibold">{ambulance.vehicle_number}</TableCell>
                  <TableCell>
                    {ambulance.vendor_id ? (
                      <Link
                        href={`/admin/vendors/${ambulance.vendor_id}`}
                        className="text-sm font-medium text-emergency hover:underline"
                      >
                        {vendorName}
                      </Link>
                    ) : (
                      <span className="text-sm text-navy-400">{vendorName}</span>
                    )}
                  </TableCell>
                  <TableCell>{categoryNames.get(ambulance.category_id) || '—'}</TableCell>
                  <TableCell>
                    {ambulance.responder_id
                      ? driverNames.get(ambulance.responder_id) || 'Assigned'
                      : ambulance.driver_name || 'Unassigned'}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Badge variant={verificationVariant(ambulance.verification_status)}>
                        {titleCase(ambulance.verification_status)}
                      </Badge>
                      {ambulance.verification_status === 'pending' && (
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            disabled={pendingKey !== null}
                            onClick={() => handleVerify(ambulance, 'approve')}
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-emergency"
                            disabled={pendingKey !== null}
                            onClick={() => {
                              setRejectReason('');
                              setRejectTarget(ambulance);
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                      {ambulance.verification_status !== 'approved' &&
                        ambulance.verification_status !== 'pending' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            disabled={pendingKey !== null}
                            onClick={() => handleVerify(ambulance, 'approve')}
                          >
                            Re-verify
                          </Button>
                        )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{titleCase(ambulance.availability)}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={ambulance.is_active ? 'success' : 'secondary'}>
                      {ambulance.is_active ? 'Active' : 'Disabled'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {documentTypes.map((documentType) =>
                        documents?.[documentType] ? (
                          <Button
                            key={documentType}
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs"
                            disabled={pendingKey !== null}
                            onClick={() => openDocument(ambulance, documentType)}
                            title={vendorAmbulanceDocumentLabels[documentType]}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {documentType === 'rc' ? 'RC' : 'Permit'}
                          </Button>
                        ) : null
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(ambulance)}
                        aria-label="Edit ambulance"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleToggle(ambulance)}
                        disabled={pendingKey !== null}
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
              );
            })}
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
            <DialogDescription>
              Assign a vendor, category and driver, then pin the exact station location.
            </DialogDescription>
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
                {fieldErrors.vehicleNumber && (
                  <p className="text-xs text-emergency-700">{fieldErrors.vehicleNumber}</p>
                )}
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
                {fieldErrors.categoryId && (
                  <p className="text-xs text-emergency-700">{fieldErrors.categoryId}</p>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ambulance-vendor">Vendor</Label>
                <Select
                  value={form.vendorId || 'none'}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, vendorId: value === 'none' ? '' : value }))
                  }
                >
                  <SelectTrigger id="ambulance-vendor">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No vendor</SelectItem>
                    {vendors.map((vendor) => (
                      <SelectItem key={vendor.id} value={vendor.id}>
                        {vendor.businessName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.vendorId && (
                  <p className="text-xs text-emergency-700">{fieldErrors.vendorId}</p>
                )}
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
                {fieldErrors.responderId && (
                  <p className="text-xs text-emergency-700">{fieldErrors.responderId}</p>
                )}
              </div>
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
              <Button type="submit" variant="emergency" disabled={pendingKey !== null || categories.length === 0}>
                {pendingKey ? 'Saving…' : 'Save ambulance'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject ambulance verification</DialogTitle>
            <DialogDescription>
              Provide a reason. The vendor will see this on their fleet page.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            placeholder="Reason for rejection"
            rows={4}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason('');
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="emergency" onClick={submitReject}>
              {pendingKey ? 'Saving…' : 'Confirm reject'}
            </Button>
          </DialogFooter>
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
