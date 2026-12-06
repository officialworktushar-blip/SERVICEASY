'use client';

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import {
  Building2,
  Download,
  FileSpreadsheet,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload
} from 'lucide-react';
import {
  bulkImportHospitalsAction,
  createHospitalAction,
  deleteHospitalAction,
  toggleHospitalAction,
  updateHospitalAction
} from '@/app/admin/hospitals/actions';
import { LocationPicker, type PickedLocation } from '@/src/components/map';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import type { Hospital } from '@/lib/supabase/types';
import {
  hospitalCreateSchema,
  hospitalImportRowSchema,
  hospitalUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

type FormState = {
  id: string;
  name: string;
  phone: string;
  type: string;
  emergencyAvailable: boolean;
  isActive: boolean;
};

const emptyForm: FormState = {
  id: '',
  name: '',
  phone: '',
  type: 'hospital',
  emergencyAvailable: true,
  isActive: true
};

const emptyLocation: PickedLocation = { lat: null, lng: null, address: '' };

function normalizeCsvRow(row: Record<string, unknown>) {
  const clean: Record<string, string> = {};
  Object.entries(row).forEach(([key, value]) => {
    if (key === '__parsed_extra') return;
    const raw = value == null ? '' : String(value);
    const safeValue = raw.startsWith("'") ? raw.slice(1) : raw;
    clean[key.trim().toLowerCase().replace(/[\s_-]+/g, '_')] = safeValue;
  });
  return {
    name: clean.name ?? '',
    address: clean.address ?? '',
    phone: clean.phone ?? '',
    type: clean.type ?? '',
    emergencyAvailable: clean.emergency_available ?? '',
    lat: clean.lat ?? clean.latitude ?? '',
    lng: clean.lng ?? clean.longitude ?? '',
    isActive: clean.is_active ?? clean.active ?? ''
  };
}

function csvCell(value: unknown) {
  const raw = value == null ? '' : String(value);
  const normalized = raw.normalize('NFKC');
  return /^[\uFEFF\s\x00-\x1f=+\-@`]/u.test(normalized) ? `'${raw}` : raw;
}

function exportHospitals(hospitals: Hospital[]) {
  const csv = Papa.unparse(
    hospitals.map((hospital) => ({
      name: csvCell(hospital.name),
      address: csvCell(hospital.address),
      phone: csvCell(hospital.phone ?? ''),
      type: csvCell(hospital.type),
      emergency_available: csvCell(String(hospital.emergency_available)),
      lat: csvCell(hospital.lat),
      lng: csvCell(hospital.lng),
      is_active: csvCell(String(hospital.is_active))
    }))
  );
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'hospitals.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export function HospitalsManager({ hospitals }: { hospitals: Hospital[] }) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);
  const [location, setLocation] = useState<PickedLocation>(emptyLocation);
  const [editorOpen, setEditorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [csvRows, setCsvRows] = useState<Record<string, unknown>[]>([]);
  const [csvName, setCsvName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const filtered = hospitals.filter((hospital) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [hospital.name, hospital.address, hospital.type, hospital.phone ?? ''].some((value) =>
      value.toLowerCase().includes(query)
    );
  });

  const csvPreview = csvRows.slice(0, 5);
  const csvValidCount = csvRows.filter((row) => hospitalImportRowSchema.safeParse(row).success).length;
  const csvInvalidRows: { index: number; message: string }[] = [];
  csvRows.forEach((row, index) => {
    const result = hospitalImportRowSchema.safeParse(row);
    if (!result.success && csvInvalidRows.length < 3) {
      csvInvalidRows.push({ index: index + 1, message: zodMessage(result.error) });
    }
  });

  function openCreate() {
    setForm(emptyForm);
    setLocation(emptyLocation);
    setError(null);
    setFieldErrors({});
    setEditorOpen(true);
  }

  function openEdit(hospital: Hospital) {
    setForm({
      id: hospital.id,
      name: hospital.name,
      phone: hospital.phone ?? '',
      type: hospital.type,
      emergencyAvailable: hospital.emergency_available,
      isActive: hospital.is_active
    });
    setLocation({ lat: hospital.lat, lng: hospital.lng, address: hospital.address });
    setError(null);
    setFieldErrors({});
    setEditorOpen(true);
  }

  function buildPayload() {
    return {
      id: form.id || undefined,
      name: form.name,
      address: location.address,
      phone: form.phone.trim() === '' ? null : form.phone,
      type: form.type,
      emergencyAvailable: form.emergencyAvailable,
      lat: location.lat ?? Number.NaN,
      lng: location.lng ?? Number.NaN,
      isActive: form.isActive
    };
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const payload = buildPayload();
    const parsed = form.id ? hospitalUpdateSchema.safeParse(payload) : hospitalCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    const data = new FormData();
    data.set('id', form.id);
    data.set('name', form.name);
    data.set('address', location.address);
    data.set('phone', form.phone);
    data.set('type', form.type);
    data.set('lat', String(location.lat ?? ''));
    data.set('lng', String(location.lng ?? ''));
    data.set('emergencyAvailable', form.emergencyAvailable ? 'on' : 'off');
    data.set('isActive', form.isActive ? 'on' : 'off');

    startTransition(async () => {
      try {
        const result = form.id ? await updateHospitalAction(data) : await createHospitalAction(data);
        if (!result.ok) {
          setError(result.error || 'Could not save the hospital.');
          setFieldErrors(result.fieldErrors || {});
          return;
        }
        setEditorOpen(false);
        setForm(emptyForm);
        setLocation(emptyLocation);
        if (result.auditWarning && result.message) setError(result.message);
        router.refresh();
      } catch {
        setError('Could not save the hospital. Please try again.');
      }
    });
  }

  function handleToggle(hospital: Hospital) {
    const data = new FormData();
    data.set('id', hospital.id);
    data.set('isActive', String(!hospital.is_active));
    startTransition(async () => {
      try {
        const result = await toggleHospitalAction(data);
        if (!result.ok) setError(result.error || 'Could not update the hospital.');
        else {
          if (result.auditWarning && result.message) setError(result.message);
          router.refresh();
        }
      } catch {
        setError('Could not update the hospital. Please try again.');
      }
    });
  }

  function confirmDelete() {
    if (!deleteId) return;
    const data = new FormData();
    data.set('id', deleteId);
    startTransition(async () => {
      try {
        const result = await deleteHospitalAction(data);
        if (!result.ok) setError(result.error || 'Could not delete the hospital.');
        else {
          if (result.auditWarning && result.message) setError(result.message);
          router.refresh();
        }
      } catch {
        setError('Could not delete the hospital. Please try again.');
      }
      setDeleteId(null);
    });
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
        if (mountedRef.current) setCsvRows(results.data.map(normalizeCsvRow));
      },
      error: () => {
        if (mountedRef.current) setError('Could not read that CSV file.');
      }
    });
  }

  function confirmImport() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await bulkImportHospitalsAction(csvRows);
        if (!result.ok) {
          setError(result.error || 'Could not import hospitals.');
          return;
        }
        setImportOpen(false);
        setCsvRows([]);
        setCsvName('');
        if (result.auditWarning && result.message) setError(result.message);
        router.refresh();
      } catch {
        setError('Could not import hospitals. Please try again.');
      }
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hospitals"
        description="Maintain the hospital directory used during booking and on the public hospital finder."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <a href="/hospitals-template.csv" download>
                <Download className="h-4 w-4" /> Template
              </a>
            </Button>
            <Button variant="outline" onClick={() => exportHospitals(hospitals)}>
              <FileSpreadsheet className="h-4 w-4" /> Export
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <Button variant="emergency" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add hospital
            </Button>
          </div>
        }
      />

      {error && !editorOpen && !importOpen && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white p-4">
        <div className="relative max-w-md">
          <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-navy-400" />
          <Input
            className="pl-9"
            placeholder="Search by name, address, type or phone"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <div className="rounded-lg border border-navy-100 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Hospital</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Emergency</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((hospital) => (
              <TableRow key={hospital.id}>
                <TableCell>
                  <span className="block font-semibold">{hospital.name}</span>
                  <span className="block max-w-xs truncate text-xs text-navy-400">{hospital.address}</span>
                </TableCell>
                <TableCell>{hospital.type}</TableCell>
                <TableCell>{hospital.phone || '—'}</TableCell>
                <TableCell>
                  <Badge variant={hospital.emergency_available ? 'success' : 'secondary'}>
                    {hospital.emergency_available ? '24x7' : 'Limited'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <button type="button" onClick={() => handleToggle(hospital)} disabled={pending}>
                    <Badge variant={hospital.is_active ? 'default' : 'secondary'}>
                      {hospital.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </button>
                </TableCell>
                <TableCell className="text-xs text-navy-400">
                  {hospital.lat.toFixed(4)}, {hospital.lng.toFixed(4)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(hospital)} aria-label={`Edit ${hospital.name}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteId(hospital.id)}
                      aria-label={`Delete ${hospital.name}`}
                    >
                      <Trash2 className="h-4 w-4 text-emergency" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {filtered.length === 0 && (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-navy-400">
            <Building2 className="h-5 w-5" /> No hospitals match this search.
          </div>
        )}
      </div>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit hospital' : 'Add hospital'}</DialogTitle>
            <DialogDescription>Place the hospital on the map so dispatch can compute distance.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="hospital-name">Hospital name</Label>
                <Input
                  id="hospital-name"
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                />
                {fieldErrors.name && <p className="text-xs text-emergency-700">{fieldErrors.name}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="hospital-type">Type</Label>
                <Input
                  id="hospital-type"
                  list="hospital-types"
                  value={form.type}
                  onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}
                />
                <datalist id="hospital-types">
                  <option value="hospital" />
                  <option value="trauma centre" />
                  <option value="clinic" />
                  <option value="diagnostic centre" />
                </datalist>
                {fieldErrors.type && <p className="text-xs text-emergency-700">{fieldErrors.type}</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hospital-phone">Phone (optional)</Label>
              <Input
                id="hospital-phone"
                value={form.phone}
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              />
              {fieldErrors.phone && <p className="text-xs text-emergency-700">{fieldErrors.phone}</p>}
            </div>
            <div className="space-y-2">
              <Label>Location</Label>
              <LocationPicker value={location} onChange={setLocation} />
              {(fieldErrors.address || fieldErrors.lat || fieldErrors.lng) && (
                <p className="text-xs text-emergency-700">
                  {fieldErrors.address || fieldErrors.lat || fieldErrors.lng}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.emergencyAvailable}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({ ...current, emergencyAvailable: checked === true }))
                  }
                />
                Emergency services available
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.isActive}
                  onCheckedChange={(checked) => setForm((current) => ({ ...current, isActive: checked === true }))}
                />
                Visible in booking and public directory
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending}>
                {pending ? 'Saving…' : 'Save hospital'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import hospitals from CSV</DialogTitle>
            <DialogDescription>
              Required columns: name, address, phone, type, emergency_available, lat, lng, is_active.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Input type="file" accept=".csv,text/csv" onChange={handleCsvFile} />
            <p className="text-xs text-navy-400">
              Need a sample? <a className="underline" href="/hospitals-template.csv" download>Download the template</a>.
            </p>
            {csvName && (
              <div className="space-y-3">
                <p className="text-sm font-semibold">
                  {csvName}: {csvRows.length} row{csvRows.length === 1 ? '' : 's'}, {csvValidCount} valid
                </p>
                {csvPreview.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-navy-100">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Address</TableHead>
                          <TableHead>Lat</TableHead>
                          <TableHead>Lng</TableHead>
                          <TableHead>Emergency</TableHead>
                          <TableHead>Active</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {csvPreview.map((row, index) => (
                          <TableRow key={index}>
                            <TableCell>{String(row.name ?? '')}</TableCell>
                            <TableCell>{String(row.address ?? '')}</TableCell>
                            <TableCell>{String(row.lat ?? '')}</TableCell>
                            <TableCell>{String(row.lng ?? '')}</TableCell>
                            <TableCell>{String(row.emergencyAvailable ?? '')}</TableCell>
                            <TableCell>{String(row.isActive ?? '')}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {csvInvalidRows.map((item) => (
                  <p key={item.index} className="text-xs text-emergency-700">
                    Row {item.index}: {item.message}
                  </p>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button variant="emergency" onClick={confirmImport} disabled={pending || csvValidCount === 0}>
              {pending ? 'Importing…' : `Import ${csvValidCount} row${csvValidCount === 1 ? '' : 's'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteId)} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete hospital?</DialogTitle>
            <DialogDescription>This cannot be undone. Hospitals linked to bookings may not be deletable.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
            <Button variant="emergency" onClick={confirmDelete} disabled={pending}>
              {pending ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
