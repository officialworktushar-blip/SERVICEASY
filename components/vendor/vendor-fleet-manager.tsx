'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import {
  Ambulance,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  MapPin,
  Pencil,
  Plus,
  Search,
  Upload
} from 'lucide-react';
import {
  bulkCreateVendorAmbulancesAction,
  createVendorAmbulanceAction,
  createVendorDriverLoginAction,
  deactivateVendorAmbulanceAction,
  setVendorAmbulanceAvailabilityAction,
  updateVendorAmbulanceAction
} from '@/app/vendor/_actions/fleet';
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
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { LocationPicker, type PickedLocation } from '@/src/components/map';
import { ambulanceEquipmentValues, type AmbulanceEquipment } from '@/lib/enums';
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { relativeTime } from '@/lib/utils';
import {
  allowedVendorDocumentMimeTypes,
  maxVendorDocumentFileSize,
  vendorDocumentExtensionForMimeType
} from '@/lib/vendor-documents';
import {
  vendorAmbulanceCreateSchema,
  vendorAmbulanceUpdateSchema,
  vendorBulkAmbulanceRowSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export type CategoryOption = { id: string; name: string };

export type VendorAmbulanceView = {
  id: string;
  vehicleNumber: string;
  categoryId: string;
  categoryName: string;
  model: string | null;
  year: number | null;
  equipment: string[];
  driverName: string | null;
  driverPhone: string | null;
  driverProfileId: string | null;
  verificationStatus: ApprovalStatus;
  rejectionReason: string | null;
  availability: ResponderStatus;
  isActive: boolean;
  stationAddress: string | null;
  stationLat: number;
  stationLng: number;
  hasRc: boolean;
  lastLocationAt: string | null;
};

type AmbulanceFormState = {
  id: string;
  vehicleNumber: string;
  categoryId: string;
  model: string;
  year: string;
  equipment: AmbulanceEquipment[];
  driverName: string;
  driverPhone: string;
  stationAddress: string;
  stationLat: string;
  stationLng: string;
  isActive: boolean;
};

type BulkRow = {
  vehicleNumber: string;
  categoryId: string;
  driverName: string;
  driverPhone: string;
};

type DriverFormState = {
  ambulanceId: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  email: string;
  password: string;
};

type Credentials = { email: string; password: string };

const equipmentLabels: Record<AmbulanceEquipment, string> = {
  oxygen: 'Oxygen',
  ventilator: 'Ventilator',
  defibrillator: 'Defibrillator',
  suction: 'Suction',
  monitor: 'Monitor',
  first_aid_kit: 'First aid kit',
  stretcher: 'Stretcher',
  wheelchair: 'Wheelchair',
  neonatal_kit: 'Neonatal kit',
  fire_extinguisher: 'Fire extinguisher'
};

function isEquipmentValue(value: string): value is AmbulanceEquipment {
  return ambulanceEquipmentValues.some((item) => item === value);
}

function emptyAmbulanceForm(categoryId: string, station: PickedLocation): AmbulanceFormState {
  return {
    id: '',
    vehicleNumber: '',
    categoryId,
    model: '',
    year: '',
    equipment: [],
    driverName: '',
    driverPhone: '',
    stationAddress: station.address,
    stationLat: station.lat === null ? '' : String(station.lat),
    stationLng: station.lng === null ? '' : String(station.lng),
    isActive: true
  };
}

function emptyBulkRow(categoryId: string): BulkRow {
  return { vehicleNumber: '', categoryId, driverName: '', driverPhone: '' };
}

function emptyDriverForm(): DriverFormState {
  return { ambulanceId: '', vehicleNumber: '', driverName: '', driverPhone: '', email: '', password: '' };
}

function normalizeCsvRow(row: Record<string, unknown>) {
  const clean: Record<string, string> = {};
  Object.entries(row).forEach(([key, value]) => {
    if (key === '__parsed_extra') return;
    const raw = value == null ? '' : String(value);
    const safeValue = raw.startsWith("'") ? raw.slice(1) : raw;
    clean[key.trim().toLowerCase().replace(/[\s_-]+/g, '_')] = safeValue;
  });
  return {
    vehicleNumber: clean.vehicle_number ?? clean.vehicle ?? '',
    category: clean.category ?? clean.category_name ?? clean.category_id ?? '',
    driverName: clean.driver_name ?? clean.driver ?? '',
    driverPhone: clean.driver_phone ?? clean.phone ?? ''
  };
}

function csvCell(value: unknown) {
  const raw = value == null ? '' : String(value);
  const normalized = raw.normalize('NFKC');
  return /^[\uFEFF\s\x00-\x1f=+\-@`]/u.test(normalized) ? `'${raw}` : raw;
}

export function VendorFleetManager({
  ambulances,
  categories,
  defaultStation
}: {
  ambulances: VendorAmbulanceView[];
  categories: CategoryOption[];
  defaultStation: PickedLocation;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [form, setForm] = useState<AmbulanceFormState>(emptyAmbulanceForm(categories[0]?.id ?? '', defaultStation));
  const [location, setLocation] = useState<PickedLocation>(defaultStation);
  const [rcFile, setRcFile] = useState<File | null>(null);
  const [permitFile, setPermitFile] = useState<File | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([emptyBulkRow(categories[0]?.id ?? '')]);
  const [importOpen, setImportOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<BulkRow[]>([]);
  const [csvName, setCsvName] = useState('');
  const [driverForm, setDriverForm] = useState<DriverFormState>(emptyDriverForm());
  const [driverOpen, setDriverOpen] = useState(false);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ambulances.filter((ambulance) => {
      if (verificationFilter !== 'all' && ambulance.verificationStatus !== verificationFilter) return false;
      if (availabilityFilter === 'online' && ambulance.availability !== 'available') return false;
      if (availabilityFilter === 'offline' && ambulance.availability === 'available') return false;
      if (!query) return true;
      return [ambulance.vehicleNumber, ambulance.driverName ?? '', ambulance.stationAddress ?? ''].some(
        (value) => value.toLowerCase().includes(query)
      );
    });
  }, [ambulances, availabilityFilter, search, verificationFilter]);

  const csvErrors = useMemo(
    () =>
      csvRows.map((row, index) => {
        const parsed = vendorBulkAmbulanceRowSchema.safeParse(row);
        return { row: index + 1, message: parsed.success ? null : zodMessage(parsed.error) };
      }),
    [csvRows]
  );

  function openCreate() {
    setForm(emptyAmbulanceForm(categories[0]?.id ?? '', defaultStation));
    setLocation(defaultStation);
    setRcFile(null);
    setPermitFile(null);
    setError(null);
    setFieldErrors({});
    setEditorOpen(true);
  }

  function openEdit(ambulance: VendorAmbulanceView) {
    setForm({
      id: ambulance.id,
      vehicleNumber: ambulance.vehicleNumber,
      categoryId: ambulance.categoryId,
      model: ambulance.model ?? '',
      year: ambulance.year === null ? '' : String(ambulance.year),
      equipment: ambulance.equipment.filter(isEquipmentValue),
      driverName: ambulance.driverName ?? '',
      driverPhone: ambulance.driverPhone ?? '',
      stationAddress: ambulance.stationAddress ?? '',
      stationLat: String(ambulance.stationLat),
      stationLng: String(ambulance.stationLng),
      isActive: ambulance.isActive
    });
    setLocation({
      lat: ambulance.stationLat,
      lng: ambulance.stationLng,
      address: ambulance.stationAddress ?? ''
    });
    setRcFile(null);
    setPermitFile(null);
    setError(null);
    setFieldErrors({});
    setEditorOpen(true);
  }

  function buildEditorPayload() {
    return {
      vehicleNumber: form.vehicleNumber,
      categoryId: form.categoryId,
      model: form.model,
      year: form.year,
      equipment: form.equipment,
      driverName: form.driverName,
      driverPhone: form.driverPhone,
      stationAddress: location.address || form.stationAddress,
      stationLat: location.lat ?? Number.NaN,
      stationLng: location.lng ?? Number.NaN,
      isActive: form.isActive
    };
  }

  async function handleEditorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setPending(true);

    const payload = buildEditorPayload();
    const parsed = form.id
      ? vendorAmbulanceUpdateSchema.safeParse({ ...payload, id: form.id })
      : vendorAmbulanceCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      setPending(false);
      return;
    }

    if (!form.id && !rcFile) {
      setError('Upload the Registration Certificate (RC).');
      setPending(false);
      return;
    }
    if (rcFile && !allowedVendorDocumentMimeTypes.includes(rcFile.type)) {
      setError('Upload a PDF, JPEG, PNG or WebP file.');
      setPending(false);
      return;
    }
    if (rcFile && rcFile.size > maxVendorDocumentFileSize) {
      setError('Files must be 5 MB or smaller.');
      setPending(false);
      return;
    }
    if (rcFile && !vendorDocumentExtensionForMimeType(rcFile.type)) {
      setError('The file extension is not supported.');
      setPending(false);
      return;
    }
    if (permitFile && !allowedVendorDocumentMimeTypes.includes(permitFile.type)) {
      setError('Permit must be a PDF, JPEG, PNG or WebP file.');
      setPending(false);
      return;
    }
    if (permitFile && permitFile.size > maxVendorDocumentFileSize) {
      setError('Files must be 5 MB or smaller.');
      setPending(false);
      return;
    }
    if (permitFile && !vendorDocumentExtensionForMimeType(permitFile.type)) {
      setError('The permit file extension is not supported.');
      setPending(false);
      return;
    }

    const data = new FormData();
    data.set('id', form.id);
    data.set('vehicleNumber', form.vehicleNumber);
    data.set('categoryId', form.categoryId);
    data.set('model', form.model);
    data.set('year', form.year);
    data.set('equipment', JSON.stringify(form.equipment));
    data.set('driverName', form.driverName);
    data.set('driverPhone', form.driverPhone);
    data.set('stationAddress', payload.stationAddress);
    data.set('stationLat', String(payload.stationLat));
    data.set('stationLng', String(payload.stationLng));
    data.set('isActive', form.isActive ? 'on' : 'off');
    if (rcFile) {
      data.set('rcFile', rcFile);
      data.set('rcFileName', rcFile.name);
    }
    if (permitFile) {
      data.set('permitFile', permitFile);
      data.set('permitFileName', permitFile.name);
    }

    try {
      const result = form.id
        ? await updateVendorAmbulanceAction(data)
        : await createVendorAmbulanceAction(data);
      if (!result.ok) {
        setError(result.error || result.message);
        setFieldErrors(result.fieldErrors || {});
        return;
      }
      toast({ title: form.id ? 'Ambulance updated' : 'Ambulance added', description: result.message, variant: 'default' });
      setEditorOpen(false);
      router.refresh();
    } catch (actionError) {
      console.error('[vendor/fleet] save failed', {
        step: 'editor',
        message: actionError instanceof Error ? actionError.message : String(actionError)
      });
      setError('Could not save the ambulance. Please try again.');
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }

  async function handleAvailability(ambulance: VendorAmbulanceView) {
    setPending(true);
    setError(null);
    try {
      const result = await setVendorAmbulanceAvailabilityAction({
        id: ambulance.id,
        available: ambulance.availability !== 'available'
      });
      if (!result.ok) setError(result.error || result.message);
      else {
        toast({ title: 'Availability updated', description: result.message, variant: 'default' });
        router.refresh();
      }
    } catch (actionError) {
      console.error('[vendor/fleet] availability failed', {
        step: 'availability',
        ambulanceId: ambulance.id,
        message: actionError instanceof Error ? actionError.message : String(actionError)
      });
      setError('Could not update availability.');
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }

  async function handleDeactivate(ambulance: VendorAmbulanceView) {
    setPending(true);
    setError(null);
    try {
      const result = await deactivateVendorAmbulanceAction({ id: ambulance.id });
      if (!result.ok) setError(result.error || result.message);
      else {
        toast({ title: 'Ambulance deactivated', description: result.message, variant: 'default' });
        router.refresh();
      }
    } catch (actionError) {
      console.error('[vendor/fleet] deactivate failed', {
        step: 'deactivate',
        ambulanceId: ambulance.id,
        message: actionError instanceof Error ? actionError.message : String(actionError)
      });
      setError('Could not deactivate the ambulance.');
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }

  async function handleBulkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const parsed = vendorBulkAmbulanceRowSchema.array().safeParse(bulkRows);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setPending(false);
      return;
    }

    try {
      const result = await bulkCreateVendorAmbulancesAction(bulkRows);
      if (!result.ok) {
        setError(result.error || result.message);
        return;
      }
      toast({ title: 'Bulk add complete', description: result.message, variant: 'default' });
      setBulkOpen(false);
      setBulkRows([emptyBulkRow(categories[0]?.id ?? '')]);
      router.refresh();
    } catch (actionError) {
      console.error('[vendor/fleet] bulk add failed', {
        step: 'bulk',
        message: actionError instanceof Error ? actionError.message : String(actionError)
      });
      setError('Could not add ambulances. Please try again.');
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }

  function downloadTemplate() {
    const csv = Papa.unparse(
      [
        {
          vehicle_number: csvCell('DL-01-AB-1234'),
          category: csvCell(categories[0]?.name ?? 'Basic'),
          driver_name: csvCell('Driver name'),
          driver_phone: csvCell('9876543210')
        }
      ],
      { header: true }
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vendor-ambulance-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    setError(null);
    setCsvRows([]);
    setCsvName('');
    if (!file) return;
    setCsvName(file.name);

    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!mountedRef.current) return;
        const rows = results.data.map(normalizeCsvRow).map((row) => {
          const categoryMatch = categories.find(
            (category) =>
              category.id === row.category ||
              category.name.toLowerCase() === row.category.toLowerCase()
          );
          return {
            vehicleNumber: row.vehicleNumber,
            categoryId: categoryMatch?.id ?? row.category,
            driverName: row.driverName,
            driverPhone: row.driverPhone
          };
        });
        setCsvRows(rows);
      },
      error: () => {
        if (mountedRef.current) setError('Could not read that CSV file.');
      }
    });
  }

  async function handleCsvImport() {
    setError(null);
    setPending(true);
    try {
      const result = await bulkCreateVendorAmbulancesAction(csvRows);
      if (!result.ok) {
        setError(result.error || result.message);
        return;
      }
      toast({ title: 'CSV import complete', description: result.message, variant: 'default' });
      setImportOpen(false);
      setCsvRows([]);
      setCsvName('');
      router.refresh();
    } catch (actionError) {
      console.error('[vendor/fleet] csv import failed', {
        step: 'csv',
        message: actionError instanceof Error ? actionError.message : String(actionError)
      });
      setError('Could not import the CSV. Please try again.');
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }

  function openDriver(ambulance: VendorAmbulanceView) {
    setDriverForm({
      ambulanceId: ambulance.id,
      vehicleNumber: ambulance.vehicleNumber,
      driverName: ambulance.driverName ?? '',
      driverPhone: ambulance.driverPhone ?? '',
      email: '',
      password: ''
    });
    setError(null);
    setFieldErrors({});
    setDriverOpen(true);
  }

  async function handleDriverSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setPending(true);

    const data = new FormData();
    data.set('ambulanceId', driverForm.ambulanceId);
    data.set('driverName', driverForm.driverName);
    data.set('driverPhone', driverForm.driverPhone);
    data.set('email', driverForm.email);
    data.set('password', driverForm.password);

    try {
      const result = await createVendorDriverLoginAction(data);
      if (!result.ok) {
        setError(result.error || result.message);
        setFieldErrors(result.fieldErrors || {});
        return;
      }
      setDriverOpen(false);
      if (result.credentials) {
        setCredentials(result.credentials);
        setCredentialsOpen(true);
      }
      toast({ title: 'Driver login created', description: result.message, variant: 'default' });
      router.refresh();
    } catch (actionError) {
      console.error('[vendor/fleet] driver login failed', {
        step: 'driver',
        message: actionError instanceof Error ? actionError.message : String(actionError)
      });
      setError('Could not create the driver login.');
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }

  async function copyCredentials() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(
        `Email: ${credentials.email}\nPassword: ${credentials.password}`
      );
      toast({ title: 'Copied', description: 'Credentials copied to clipboard.', variant: 'default' });
    } catch {
      setError('Could not copy credentials. Select and copy them manually.');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ambulances"
        description="Add, verify and manage your fleet. New ambulances stay offline until admin approval."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
              <FileSpreadsheet className="h-4 w-4" /> Bulk add
            </Button>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <Button variant="emergency" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add ambulance
            </Button>
          </div>
        }
      />

      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="fleet">
        <TabsList className="w-full justify-start sm:w-auto">
          <TabsTrigger value="fleet">Fleet</TabsTrigger>
          <TabsTrigger value="guide">Verification guide</TabsTrigger>
        </TabsList>

        <TabsContent value="guide" className="space-y-3">
          <div className="rounded-lg border border-navy-100 bg-white p-4 text-sm text-navy-600">
            <ol className="list-decimal space-y-2 pl-5">
              <li>Add the ambulance with vehicle number, category, driver details and station location.</li>
              <li>Upload a clear RC document for every ambulance.</li>
              <li>Wait for admin verification; the Online toggle stays locked until approval.</li>
              <li>Create a driver login and share the one-time credentials securely.</li>
            </ol>
          </div>
        </TabsContent>

        <TabsContent value="fleet" className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-navy-100 bg-white p-4 sm:grid-cols-3">
            <div className="relative sm:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
              <Input
                className="pl-9"
                placeholder="Search vehicle or driver"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <Select value={verificationFilter} onValueChange={setVerificationFilter}>
              <SelectTrigger aria-label="Filter by verification">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any verification</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
            <Select value={availabilityFilter} onValueChange={setAvailabilityFilter}>
              <SelectTrigger aria-label="Filter by availability">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any availability</SelectItem>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="offline">Offline</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((ambulance) => {
              const online = ambulance.availability === 'available';
              const verified = ambulance.verificationStatus === 'approved';
              return (
                <div key={ambulance.id} className="rounded-lg border border-navy-100 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{ambulance.vehicleNumber}</p>
                      <p className="text-xs text-navy-400">
                        {ambulance.categoryName}
                        {ambulance.model ? ` · ${ambulance.model}` : ''}
                        {ambulance.year ? ` · ${ambulance.year}` : ''}
                      </p>
                    </div>
                    <Badge
                      variant={
                        verified
                          ? 'success'
                          : ambulance.verificationStatus === 'rejected' ||
                              ambulance.verificationStatus === 'suspended'
                            ? 'emergency'
                            : 'warning'
                      }
                    >
                      {verified ? 'Verified' : 'Awaiting admin verification'}
                    </Badge>
                  </div>
                  <div className="mt-3 space-y-1 text-sm">
                    <p>
                      <span className="text-navy-400">Driver: </span>
                      {ambulance.driverName || 'Not assigned'}
                      {ambulance.driverPhone ? ` · ${ambulance.driverPhone}` : ''}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-navy-400">
                      <MapPin className="h-3 w-3" />
                      {ambulance.stationAddress || `${ambulance.stationLat}, ${ambulance.stationLng}`}
                      {' · '}
                      {ambulance.lastLocationAt ? relativeTime(ambulance.lastLocationAt) : 'no live location'}
                    </p>
                    {ambulance.verificationStatus === 'rejected' && ambulance.rejectionReason && (
                      <p className="text-xs text-emergency-700">{ambulance.rejectionReason}</p>
                    )}
                    {!ambulance.hasRc && <p className="text-xs text-emergency-700">RC missing</p>}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={online}
                        disabled={!verified || !ambulance.isActive || pending}
                        onCheckedChange={() => void handleAvailability(ambulance)}
                        aria-label={`Toggle online status for ${ambulance.vehicleNumber}`}
                      />
                      <span className="text-xs font-medium">{online ? 'Online' : 'Offline'}</span>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openDriver(ambulance)}
                        aria-label="Create driver login"
                      >
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(ambulance)}
                        aria-label="Edit ambulance"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {ambulance.isActive && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleDeactivate(ambulance)}
                          disabled={pending}
                          aria-label="Deactivate ambulance"
                        >
                          <CheckCircle2 className="h-4 w-4 text-emergency" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {!verified && <p className="mt-2 text-xs text-navy-400">Awaiting admin verification</p>}
                  {!ambulance.isActive && <p className="mt-2 text-xs text-emergency-700">Deactivated</p>}
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="flex items-center justify-center gap-2 rounded-lg border border-navy-100 bg-white p-10 text-sm text-navy-400">
                <Ambulance className="h-5 w-5" /> No ambulances match these filters.
              </div>
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-lg border border-navy-100 bg-white md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Online</TableHead>
                  <TableHead>Last location</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((ambulance) => {
                  const online = ambulance.availability === 'available';
                  const verified = ambulance.verificationStatus === 'approved';
                  return (
                    <TableRow key={ambulance.id}>
                      <TableCell>
                        <p className="font-semibold">{ambulance.vehicleNumber}</p>
                        <p className="text-xs text-navy-400">
                          {ambulance.model || '—'} {ambulance.year ? `· ${ambulance.year}` : ''}
                        </p>
                      </TableCell>
                      <TableCell>{ambulance.categoryName}</TableCell>
                      <TableCell>
                        <p className="text-sm">{ambulance.driverName || 'Not assigned'}</p>
                        <p className="text-xs text-navy-400">{ambulance.driverPhone || '—'}</p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            verified
                              ? 'success'
                              : ambulance.verificationStatus === 'rejected' ||
                                  ambulance.verificationStatus === 'suspended'
                                ? 'emergency'
                                : 'warning'
                          }
                        >
                          {verified ? 'Verified' : 'Awaiting admin verification'}
                        </Badge>
                        {!ambulance.hasRc && <p className="mt-1 text-xs text-emergency-700">RC missing</p>}
                        {ambulance.verificationStatus === 'rejected' && ambulance.rejectionReason && (
                          <p className="mt-1 text-xs text-emergency-700">{ambulance.rejectionReason}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={online}
                            disabled={!verified || !ambulance.isActive || pending}
                            onCheckedChange={() => void handleAvailability(ambulance)}
                            aria-label={`Toggle online status for ${ambulance.vehicleNumber}`}
                          />
                          <span className="text-xs font-medium">{online ? 'Online' : 'Offline'}</span>
                        </div>
                        {!verified && <p className="mt-1 text-xs text-navy-400">Awaiting admin verification</p>}
                        {!ambulance.isActive && <p className="mt-1 text-xs text-emergency-700">Deactivated</p>}
                      </TableCell>
                      <TableCell className="text-xs text-navy-500">
                        <p>{ambulance.lastLocationAt ? relativeTime(ambulance.lastLocationAt) : 'Never'}</p>
                        <p className="text-navy-400">
                          <MapPin className="mr-1 inline h-3 w-3" />
                          {ambulance.stationAddress || `${ambulance.stationLat}, ${ambulance.stationLng}`}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openDriver(ambulance)}
                            aria-label="Create driver login"
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(ambulance)}
                            aria-label="Edit ambulance"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {ambulance.isActive && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void handleDeactivate(ambulance)}
                              disabled={pending}
                              aria-label="Deactivate ambulance"
                            >
                              <CheckCircle2 className="h-4 w-4 text-emergency" />
                            </Button>
                          )}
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
        </TabsContent>
      </Tabs>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit ambulance' : 'Add ambulance'}</DialogTitle>
            <DialogDescription>Every field is saved privately and reviewed by the admin team.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditorSubmit} className="space-y-5" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vendor-vehicle">Vehicle number</Label>
                <Input
                  id="vendor-vehicle"
                  value={form.vehicleNumber}
                  placeholder="DL-01-AB-1234"
                  onChange={(event) => setForm((current) => ({ ...current, vehicleNumber: event.target.value }))}
                  aria-invalid={Boolean(fieldErrors.vehicleNumber)}
                />
                {fieldErrors.vehicleNumber && (
                  <p className="text-xs font-medium text-emergency-700">{fieldErrors.vehicleNumber}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-ambulance-category">Category</Label>
                <Select
                  value={form.categoryId}
                  onValueChange={(value) => setForm((current) => ({ ...current, categoryId: value }))}
                >
                  <SelectTrigger id="vendor-ambulance-category">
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
                  <p className="text-xs font-medium text-emergency-700">{fieldErrors.categoryId}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vendor-model">Model</Label>
                <Input
                  id="vendor-model"
                  value={form.model}
                  placeholder="e.g. Force Traveller"
                  onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-year">Year</Label>
                <Input
                  id="vendor-year"
                  inputMode="numeric"
                  placeholder="2022"
                  value={form.year}
                  onChange={(event) => setForm((current) => ({ ...current, year: event.target.value }))}
                  aria-invalid={Boolean(fieldErrors.year)}
                />
                {fieldErrors.year && <p className="text-xs font-medium text-emergency-700">{fieldErrors.year}</p>}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Equipment</Label>
              <div className="grid grid-cols-2 gap-3 rounded-md border border-navy-100 p-3 sm:grid-cols-3">
                {ambulanceEquipmentValues.map((item) => (
                  <label key={item} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.equipment.includes(item)}
                      onCheckedChange={(checked) =>
                        setForm((current) => ({
                          ...current,
                          equipment:
                            checked === true
                              ? [...current.equipment, item]
                              : current.equipment.filter((value) => value !== item)
                        }))
                      }
                    />
                    {equipmentLabels[item]}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vendor-driver-name">Driver name</Label>
                <Input
                  id="vendor-driver-name"
                  value={form.driverName}
                  onChange={(event) => setForm((current) => ({ ...current, driverName: event.target.value }))}
                  aria-invalid={Boolean(fieldErrors.driverName)}
                />
                {fieldErrors.driverName && (
                  <p className="text-xs font-medium text-emergency-700">{fieldErrors.driverName}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-driver-phone">Driver phone</Label>
                <Input
                  id="vendor-driver-phone"
                  type="tel"
                  value={form.driverPhone}
                  placeholder="9876543210"
                  onChange={(event) => setForm((current) => ({ ...current, driverPhone: event.target.value }))}
                  aria-invalid={Boolean(fieldErrors.driverPhone)}
                />
                {fieldErrors.driverPhone && (
                  <p className="text-xs font-medium text-emergency-700">{fieldErrors.driverPhone}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="vendor-station">Station address</Label>
              <Input
                id="vendor-station"
                value={location.address || form.stationAddress}
                onChange={(event) => {
                  const address = event.target.value;
                  setForm((current) => ({ ...current, stationAddress: address }));
                  setLocation((current) => ({ ...current, address }));
                }}
                aria-invalid={Boolean(fieldErrors.stationAddress)}
              />
              {fieldErrors.stationAddress && (
                <p className="text-xs font-medium text-emergency-700">{fieldErrors.stationAddress}</p>
              )}
            </div>

            <LocationPicker value={location} onChange={setLocation} className="h-[260px]" />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vendor-rc">Registration Certificate (RC)</Label>
                <Input
                  id="vendor-rc"
                  type="file"
                  accept={allowedVendorDocumentMimeTypes.join(',')}
                  onChange={(event) => setRcFile(event.target.files?.[0] ?? null)}
                />
                <p className="text-xs text-navy-400">
                  {form.id ? 'Leave empty to keep the current RC.' : 'Required. PDF, JPEG, PNG or WebP up to 5 MB.'}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-permit">Permit (optional)</Label>
                <Input
                  id="vendor-permit"
                  type="file"
                  accept={allowedVendorDocumentMimeTypes.join(',')}
                  onChange={(event) => setPermitFile(event.target.files?.[0] ?? null)}
                />
                <p className="text-xs text-navy-400">
                  {form.id ? 'Leave empty to keep the current permit.' : 'PDF, JPEG, PNG or WebP up to 5 MB.'}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={(checked) => setForm((current) => ({ ...current, isActive: checked === true }))}
              />
              Active in fleet
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending}>
                {pending ? 'Saving…' : form.id ? 'Save changes' : 'Add ambulance'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk add ambulances</DialogTitle>
            <DialogDescription>
              Station location defaults to your business location. You can edit each ambulance later.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBulkSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-3">
              {bulkRows.map((row, index) => (
                <div key={index} className="grid gap-3 rounded-md border border-navy-100 p-3 sm:grid-cols-4">
                  <Input
                    aria-label={`Vehicle number row ${index + 1}`}
                    placeholder="Vehicle number"
                    value={row.vehicleNumber}
                    onChange={(event) =>
                      setBulkRows((current) =>
                        current.map((item, rowIndex) =>
                          rowIndex === index ? { ...item, vehicleNumber: event.target.value } : item
                        )
                      )
                    }
                  />
                  <Select
                    value={row.categoryId}
                    onValueChange={(value) =>
                      setBulkRows((current) =>
                        current.map((item, rowIndex) =>
                          rowIndex === index ? { ...item, categoryId: value } : item
                        )
                      )
                    }
                  >
                    <SelectTrigger aria-label={`Category row ${index + 1}`}>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    aria-label={`Driver name row ${index + 1}`}
                    placeholder="Driver name"
                    value={row.driverName}
                    onChange={(event) =>
                      setBulkRows((current) =>
                        current.map((item, rowIndex) =>
                          rowIndex === index ? { ...item, driverName: event.target.value } : item
                        )
                      )
                    }
                  />
                  <Input
                    aria-label={`Driver phone row ${index + 1}`}
                    placeholder="Driver phone"
                    value={row.driverPhone}
                    onChange={(event) =>
                      setBulkRows((current) =>
                        current.map((item, rowIndex) =>
                          rowIndex === index ? { ...item, driverPhone: event.target.value } : item
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBulkRows((current) => [...current, emptyBulkRow(categories[0]?.id ?? '')])}
            >
              <Plus className="h-4 w-4" /> Add row
            </Button>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending || categories.length === 0}>
                {pending ? 'Adding…' : `Add ${bulkRows.length} ambulance(s)`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import ambulances from CSV</DialogTitle>
            <DialogDescription>
              Columns: vehicle_number, category, driver_name, driver_phone. Preview and fix errors before import.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={downloadTemplate}>
                <Download className="h-4 w-4" /> Download template
              </Button>
              <Button variant="outline" size="sm" onClick={() => csvInputRef.current?.click()}>
                <Upload className="h-4 w-4" /> Choose CSV
              </Button>
              <Input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleCsvFile}
              />
            </div>

            {csvName && <p className="text-sm font-medium">{csvName}</p>}

            {csvRows.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">
                  {csvRows.length} row(s) · {csvErrors.filter((item) => item.message === null).length} valid
                </p>
                <div className="overflow-x-auto rounded-md border border-navy-100">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Row</TableHead>
                        <TableHead>Vehicle</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Driver</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {csvRows.slice(0, 10).map((row, index) => (
                        <TableRow key={index}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell>{row.vehicleNumber}</TableCell>
                          <TableCell>{categoryNames.get(row.categoryId) ?? row.categoryId}</TableCell>
                          <TableCell>{row.driverName}</TableCell>
                          <TableCell>{row.driverPhone}</TableCell>
                          <TableCell>
                            {csvErrors[index]?.message ? (
                              <span className="text-xs text-emergency-700">{csvErrors[index]?.message}</span>
                            ) : (
                              <Badge variant="success">Ready</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setImportOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="emergency"
                disabled={pending || csvRows.length === 0 || csvErrors.some((item) => item.message !== null)}
                onClick={() => void handleCsvImport()}
              >
                {pending ? 'Importing…' : `Import ${csvRows.length} ambulance(s)`}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={driverOpen} onOpenChange={setDriverOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create driver login</DialogTitle>
            <DialogDescription>
              Creates a responder account for {driverForm.vehicleNumber}. Save the temporary password when shown.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDriverSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="driver-name">Driver name</Label>
                <Input
                  id="driver-name"
                  value={driverForm.driverName}
                  onChange={(event) => setDriverForm((current) => ({ ...current, driverName: event.target.value }))}
                  aria-invalid={Boolean(fieldErrors.driverName)}
                />
                {fieldErrors.driverName && (
                  <p className="text-xs font-medium text-emergency-700">{fieldErrors.driverName}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="driver-phone">Driver phone</Label>
                <Input
                  id="driver-phone"
                  type="tel"
                  value={driverForm.driverPhone}
                  onChange={(event) => setDriverForm((current) => ({ ...current, driverPhone: event.target.value }))}
                  aria-invalid={Boolean(fieldErrors.driverPhone)}
                />
                {fieldErrors.driverPhone && (
                  <p className="text-xs font-medium text-emergency-700">{fieldErrors.driverPhone}</p>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="driver-email">Driver email</Label>
              <Input
                id="driver-email"
                type="email"
                value={driverForm.email}
                onChange={(event) => setDriverForm((current) => ({ ...current, email: event.target.value }))}
                aria-invalid={Boolean(fieldErrors.email)}
              />
              {fieldErrors.email && <p className="text-xs font-medium text-emergency-700">{fieldErrors.email}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="driver-password">Temporary password</Label>
              <Input
                id="driver-password"
                type="text"
                autoComplete="new-password"
                value={driverForm.password}
                onChange={(event) => setDriverForm((current) => ({ ...current, password: event.target.value }))}
                aria-invalid={Boolean(fieldErrors.password)}
              />
              {fieldErrors.password && (
                <p className="text-xs font-medium text-emergency-700">{fieldErrors.password}</p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDriverOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending}>
                {pending ? 'Creating…' : 'Create login'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={credentialsOpen} onOpenChange={setCredentialsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save these credentials</DialogTitle>
            <DialogDescription>The password will not be shown again.</DialogDescription>
          </DialogHeader>
          {credentials && (
            <div className="space-y-3 rounded-md border border-navy-100 bg-surface p-4 text-sm">
              <p><span className="font-semibold">Email:</span> {credentials.email}</p>
              <p><span className="font-semibold">Password:</span> {credentials.password}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => void copyCredentials()}>
              <Copy className="h-4 w-4" /> Copy
            </Button>
            <Button variant="emergency" onClick={() => setCredentialsOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
