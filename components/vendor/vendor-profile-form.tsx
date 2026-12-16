'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { FileText, Lock, Save, Upload } from 'lucide-react';
import { saveVendorDocumentAction, saveVendorProfileAction } from '@/app/vendor/_actions/profile';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { LocationPicker, type PickedLocation } from '@/src/components/map/location-picker';
import type { ApprovalStatus } from '@/lib/supabase/types';
import { formatDateTime, titleCase } from '@/lib/utils';
import {
  allowedVendorDocumentMimeTypes,
  identityProofSubtypeLabels,
  identityProofSubtypeValues,
  maxVendorDocumentFileSize,
  vendorDocumentExtensionForMimeType,
  vendorDocumentLabels,
  vendorDocumentTypes,
  type IdentityProofSubtype,
  type VendorDocumentStatus,
  type VendorDocumentType
} from '@/lib/vendor-documents';
import { vendorProfileUpdateSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

export type VendorProfileDocumentView = {
  type: VendorDocumentType;
  required: boolean;
  subtype: IdentityProofSubtype | null;
  uploaded: boolean;
  status: VendorDocumentStatus;
  fileName: string;
  uploadedAt: string;
  reason?: string;
  url: string | null;
};

type VendorProfileFormState = {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  gstNo: string;
};

const statusVariant: Record<
  VendorDocumentStatus | 'not_uploaded',
  'warning' | 'success' | 'emergency' | 'secondary'
> = {
  not_uploaded: 'secondary',
  pending: 'warning',
  verified: 'success',
  rejected: 'emergency'
};

function documentStatusLabel(document: VendorProfileDocumentView): string {
  if (!document.uploaded) return 'Not uploaded';
  if (document.status === 'pending') return 'Uploaded';
  return titleCase(document.status);
}

export function VendorProfileForm({
  email,
  businessName,
  ownerName,
  phone,
  city,
  address,
  gstNo,
  location,
  approvalStatus,
  documents
}: {
  email: string;
  businessName: string;
  ownerName: string;
  phone: string;
  city: string;
  address: string;
  gstNo: string;
  location: PickedLocation;
  approvalStatus: ApprovalStatus;
  documents: VendorProfileDocumentView[];
}) {
  const { toast } = useToast();
  const [profile, setProfile] = useState<VendorProfileFormState>({
    businessName,
    ownerName,
    phone,
    email,
    city,
    address,
    gstNo
  });
  const [pickedLocation, setPickedLocation] = useState<PickedLocation>(location);
  const [docs, setDocs] = useState<VendorProfileDocumentView[]>(documents);
  const [idSubtype, setIdSubtype] = useState<IdentityProofSubtype>(
    documents.find((item) => item.type === 'identity_proof')?.subtype ?? 'aadhaar'
  );
  const [busyType, setBusyType] = useState<VendorDocumentType | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploadType, setUploadType] = useState<VendorDocumentType | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setDocs(documents);
  }, [documents]);

  useEffect(() => {
    setProfile({ businessName, ownerName, phone, email, city, address, gstNo });
    setPickedLocation(location);
  }, [address, businessName, city, email, gstNo, location, ownerName, phone]);

  function updateProfile(field: keyof VendorProfileFormState, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  function chooseFile(type: VendorDocumentType) {
    setError(null);
    setUploadType(type);
    fileInputRef.current?.click();
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const type = uploadType;
    const file = event.target.files?.[0];
    event.target.value = '';
    setUploadType(null);
    if (!type || !file) return;

    setError(null);
    if (!allowedVendorDocumentMimeTypes.includes(file.type)) {
      setError('Upload a PDF, JPEG, PNG or WebP file.');
      return;
    }
    if (file.size > maxVendorDocumentFileSize) {
      setError('Files must be 5 MB or smaller.');
      return;
    }
    if (!vendorDocumentExtensionForMimeType(file.type)) {
      setError('The file extension is not supported.');
      return;
    }

    setBusyType(type);
    try {
      const formData = new FormData();
      formData.set('documentType', type);
      formData.set('file', file);
      formData.set('fileName', file.name);
      if (type === 'identity_proof') formData.set('subtype', idSubtype);

      const result = await saveVendorDocumentAction(formData);
      if (!mountedRef.current) return;
      if (!result.ok) {
        setError(result.error || result.message || 'Could not save the document.');
        return;
      }

      toast({ title: 'Document uploaded', description: result.message, variant: 'default' });
      setDocs((current) =>
        current.map((item) =>
          item.type === type
            ? {
                ...item,
                subtype: type === 'identity_proof' ? idSubtype : item.subtype,
                uploaded: true,
                status: 'pending',
                fileName: file.name,
                uploadedAt: new Date().toISOString(),
                reason: undefined,
                url: null
              }
            : item
        )
      );
    } catch (uploadError) {
      console.error('[vendor/profile] document upload failed', {
        step: 'saveVendorDocumentAction',
        documentType: type,
        message: uploadError instanceof Error ? uploadError.message : String(uploadError)
      });
      if (mountedRef.current) setError('Could not upload the file. Please try again.');
    } finally {
      if (mountedRef.current) setBusyType(null);
    }
  }

  async function handleSaveProfile() {
    setError(null);
    setFieldErrors({});

    if (pickedLocation.lat === null || pickedLocation.lng === null) {
      setError('Place your business on the map.');
      return;
    }

    const parsed = vendorProfileUpdateSchema.safeParse({
      ...profile,
      location: {
        lat: pickedLocation.lat,
        lng: pickedLocation.lng,
        address: profile.address
      }
    });

    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    setSavingProfile(true);
    try {
      const result = await saveVendorProfileAction(parsed.data);
      if (!mountedRef.current) return;
      if (!result.ok) {
        setError(result.error || result.message || 'Could not save your profile.');
        setFieldErrors(result.fieldErrors || {});
        return;
      }

      toast({ title: 'Profile saved', description: result.message, variant: 'default' });
      setPickedLocation((current) => ({ ...current, address: profile.address }));
    } catch (saveError) {
      console.error('[vendor/profile] profile save failed', {
        step: 'saveVendorProfileAction',
        message: saveError instanceof Error ? saveError.message : String(saveError)
      });
      if (mountedRef.current) setError('Could not save your profile.');
    } finally {
      if (mountedRef.current) setSavingProfile(false);
    }
  }

  return (
    <div className="space-y-4">
      {approvalStatus === 'pending' && (
        <Alert>
          <AlertTitle>Application under review</AlertTitle>
          <AlertDescription>
            Your account is under review. Upload your Identity Proof (Aadhaar or PAN) so we can
            approve you faster.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Business profile</CardTitle>
          <CardDescription>Your contact details and service location.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="vendor-profile-business">Business name</Label>
              <Input
                id="vendor-profile-business"
                value={profile.businessName}
                onChange={(event) => updateProfile('businessName', event.target.value)}
                aria-invalid={Boolean(fieldErrors.businessName)}
                disabled={savingProfile}
              />
              {fieldErrors.businessName && (
                <p className="text-xs font-medium text-emergency-700">{fieldErrors.businessName}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="vendor-profile-owner">Owner name</Label>
              <Input
                id="vendor-profile-owner"
                value={profile.ownerName}
                onChange={(event) => updateProfile('ownerName', event.target.value)}
                aria-invalid={Boolean(fieldErrors.ownerName)}
                disabled={savingProfile}
              />
              {fieldErrors.ownerName && (
                <p className="text-xs font-medium text-emergency-700">{fieldErrors.ownerName}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="vendor-profile-phone">Phone</Label>
              <Input
                id="vendor-profile-phone"
                type="tel"
                value={profile.phone}
                onChange={(event) => updateProfile('phone', event.target.value)}
                aria-invalid={Boolean(fieldErrors.phone)}
                disabled={savingProfile}
              />
              {fieldErrors.phone && <p className="text-xs font-medium text-emergency-700">{fieldErrors.phone}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="vendor-profile-email">Login email</Label>
              <Input
                id="vendor-profile-email"
                type="email"
                value={profile.email}
                onChange={(event) => updateProfile('email', event.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                disabled={savingProfile}
              />
              {fieldErrors.email && <p className="text-xs font-medium text-emergency-700">{fieldErrors.email}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="vendor-profile-city">City</Label>
              <Input
                id="vendor-profile-city"
                value={profile.city}
                onChange={(event) => updateProfile('city', event.target.value)}
                aria-invalid={Boolean(fieldErrors.city)}
                disabled={savingProfile}
              />
              {fieldErrors.city && <p className="text-xs font-medium text-emergency-700">{fieldErrors.city}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="vendor-profile-gst">GST number</Label>
              <Input
                id="vendor-profile-gst"
                value={profile.gstNo}
                onChange={(event) => updateProfile('gstNo', event.target.value)}
                aria-invalid={Boolean(fieldErrors.gstNo)}
                disabled={savingProfile}
              />
              {fieldErrors.gstNo && <p className="text-xs font-medium text-emergency-700">{fieldErrors.gstNo}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="vendor-profile-address">Business address</Label>
            <Input
              id="vendor-profile-address"
              value={profile.address}
              onChange={(event) => updateProfile('address', event.target.value)}
              aria-invalid={Boolean(fieldErrors.address)}
              disabled={savingProfile}
            />
            {fieldErrors.address && <p className="text-xs font-medium text-emergency-700">{fieldErrors.address}</p>}
          </div>

          <div className="space-y-2">
            <Label>Service location</Label>
            <LocationPicker
              value={pickedLocation}
              onChange={setPickedLocation}
              className="h-[280px]"
            />
            <p className="text-xs text-navy-400">
              New ambulances use this as their default station location.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button type="button" size="sm" onClick={handleSaveProfile} disabled={savingProfile}>
              <Save className="h-4 w-4" /> {savingProfile ? 'Saving…' : 'Save profile'}
            </Button>
            {approvalStatus !== 'approved' && (
              <span className="flex items-center gap-1 text-xs font-medium text-navy-500">
                <Lock className="h-3.5 w-3.5" /> Fleet unlocks after approval
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card id="documents">
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            PDF, JPEG, PNG or WebP up to 5 MB. Files are private and visible only to you and admins.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {vendorDocumentTypes.map((type) => {
            const document = docs.find((item) => item.type === type);
            const busy = busyType === type;
            const view: VendorProfileDocumentView = document ?? {
              type,
              required: type === 'identity_proof',
              subtype: null,
              uploaded: false,
              status: 'pending',
              fileName: '',
              uploadedAt: '',
              url: null
            };

            return (
              <div key={type} className="rounded-md border border-navy-100 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {vendorDocumentLabels[type]}
                      {type === 'identity_proof' && view.subtype
                        ? ` · ${identityProofSubtypeLabels[view.subtype]}`
                        : ''}
                    </p>
                    <p className="text-xs text-navy-400">
                      {view.uploaded
                        ? `${view.fileName} · ${formatDateTime(view.uploadedAt)}`
                        : 'Not uploaded'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={view.required ? 'default' : 'outline'}>
                      {view.required ? 'Required' : 'Optional'}
                    </Badge>
                    <Badge variant={statusVariant[view.uploaded ? view.status : 'not_uploaded']}>
                      {documentStatusLabel(view)}
                    </Badge>
                  </div>
                </div>

                {view.reason && <p className="mt-2 text-xs text-emergency-700">{view.reason}</p>}

                {type === 'identity_proof' && (
                  <div className="mt-3 space-y-1.5">
                    <Label htmlFor="vendor-identity-subtype" className="text-xs">
                      Identity proof type
                    </Label>
                    <Select
                      value={idSubtype}
                      onValueChange={(value) => {
                        if (value === 'aadhaar' || value === 'pan') setIdSubtype(value);
                      }}
                    >
                      <SelectTrigger id="vendor-identity-subtype" className="w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {identityProofSubtypeValues.map((subtype) => (
                          <SelectItem key={subtype} value={subtype}>
                            {identityProofSubtypeLabels[subtype]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => chooseFile(type)}
                    disabled={busy}
                  >
                    <Upload className="h-4 w-4" /> {view.uploaded ? 'Replace' : 'Upload'}
                  </Button>
                  {view.url && (
                    <Button asChild variant="ghost" size="sm">
                      <a href={view.url} target="_blank" rel="noreferrer">
                        <FileText className="h-4 w-4" /> View
                      </a>
                    </Button>
                  )}
                  {busy && <span className="text-xs text-navy-400">Uploading…</span>}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Input
        ref={fileInputRef}
        type="file"
        accept={allowedVendorDocumentMimeTypes.join(',')}
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}
