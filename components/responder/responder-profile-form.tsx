'use client';

import { useEffect, useRef, useState, useTransition, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Lock, Save, Upload } from 'lucide-react';
import {
  saveResponderDocumentAction,
  saveResponderProfileAction
} from '@/app/responder/profile/actions';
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
import { createClient } from '@/lib/supabase/client';
import { errorFieldValue } from '@/lib/error-fields';
import {
  allowedDocumentMimeTypes,
  documentExtensionForMimeType,
  identityProofSubtypeLabels,
  identityProofSubtypeValues,
  isRequiredDocumentType,
  maxDocumentFileSize,
  responderDocumentLabels,
  responderDocumentTypes,
  type IdentityProofSubtype,
  type ResponderDocumentStatus,
  type ResponderDocumentType
} from '@/lib/responder-documents';
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { titleCase } from '@/lib/utils';

export type ProfileDocumentView = {
  type: ResponderDocumentType;
  required: boolean;
  subtype: IdentityProofSubtype | null;
  uploaded: boolean;
  status: ResponderDocumentStatus;
  fileName: string;
  uploadedAt: string;
  reason?: string;
  url: string | null;
};

const statusVariant: Record<ResponderDocumentStatus | 'not_uploaded', 'warning' | 'success' | 'emergency' | 'secondary'> = {
  not_uploaded: 'secondary',
  pending: 'warning',
  verified: 'success',
  rejected: 'emergency'
};

function documentStatusLabel(document: ProfileDocumentView): string {
  if (!document.uploaded) return 'Not uploaded';
  if (document.status === 'pending') return 'Uploaded';
  return titleCase(document.status);
}

function formatDate(value: string) {
  return value ? new Date(value).toLocaleString() : '';
}

export function ResponderProfileForm({
  responderId,
  email,
  fullName,
  phone,
  vehicleNumber,
  licenseNo,
  categoryName,
  approvalStatus,
  currentStatus,
  documents
}: {
  responderId: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  vehicleNumber: string;
  licenseNo: string | null;
  categoryName: string | null;
  approvalStatus: ApprovalStatus;
  currentStatus: ResponderStatus;
  documents: ProfileDocumentView[];
}) {
  const router = useRouter();
  const [profile, setProfile] = useState({ fullName, phone: phone ?? '', vehicleNumber, licenseNo: licenseNo ?? '' });
  const [docs, setDocs] = useState<ProfileDocumentView[]>(documents);
  const [idSubtype, setIdSubtype] = useState<IdentityProofSubtype>(
    documents.find((item) => item.type === 'identity_proof')?.subtype ?? 'aadhaar'
  );
  const [busyType, setBusyType] = useState<ResponderDocumentType | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [uploadType, setUploadType] = useState<ResponderDocumentType | null>(null);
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
    setProfile({ fullName, phone: phone ?? '', vehicleNumber, licenseNo: licenseNo ?? '' });
  }, [fullName, phone, vehicleNumber, licenseNo]);

  function updateProfile(field: keyof typeof profile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  function chooseFile(type: ResponderDocumentType) {
    setError(null);
    setSuccess(null);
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
    setSuccess(null);
    if (!allowedDocumentMimeTypes.includes(file.type)) {
      setError('Upload a PDF, JPEG, PNG or WebP file.');
      return;
    }
    if (file.size > maxDocumentFileSize) {
      setError('Files must be 5 MB or smaller.');
      return;
    }

    const extension = documentExtensionForMimeType(file.type);
    if (!extension) {
      setError('Upload a PDF, JPEG, PNG or WebP file.');
      return;
    }

    setBusyType(type);
    try {
      const supabase = createClient();
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!mountedRef.current) return;
      if (!user) {
        setError('Your session expired. Sign in again.');
        setBusyType(null);
        return;
      }

      const path = `${responderId}/${type}-${Date.now()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('responder-documents')
        .upload(path, file, { contentType: file.type, upsert: true });

      if (!mountedRef.current) return;
      if (uploadError) {
        console.error('[responder/profile] document upload failed', {
          step: 'storage.upload',
          responderId,
          documentType: type,
          message: uploadError.message,
          code: errorFieldValue(uploadError, 'code'),
          details: errorFieldValue(uploadError, 'details'),
          hint: errorFieldValue(uploadError, 'hint')
        });
        setError('Could not upload the file. Check the storage policy and try again.');
        setBusyType(null);
        return;
      }

      const data = new FormData();
      data.set('documentType', type);
      data.set('path', path);
      data.set('fileName', file.name);
      if (type === 'identity_proof') data.set('subtype', idSubtype);

      startTransition(async () => {
        try {
          const result = await saveResponderDocumentAction(data);
          if (!mountedRef.current) return;
          if (!result.ok) {
            setError(result.error || 'Could not save the document record.');
          } else {
            setSuccess(result.message || 'Document uploaded.');
            setDocs((current) =>
              current.map((item) =>
                item.type === type
                  ? {
                      ...item,
                      required: isRequiredDocumentType(type),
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
          }
          router.refresh();
        } catch (err) {
          console.error('[responder/profile] document save failed', {
            step: 'saveResponderDocumentAction',
            responderId,
            documentType: type,
            message: err instanceof Error ? err.message : String(err)
          });
          if (mountedRef.current) setError('Could not save the document record.');
        } finally {
          if (mountedRef.current) setBusyType(null);
        }
      });
    } catch (err) {
      console.error('[responder/profile] document upload threw', {
        step: 'storage.upload',
        responderId,
        documentType: type,
        message: err instanceof Error ? err.message : String(err)
      });
      if (mountedRef.current) {
        setError('Could not upload the file. Please try again.');
        setBusyType(null);
      }
    }
  }

  async function handleSaveProfile() {
    setError(null);
    setSuccess(null);
    setSavingProfile(true);
    try {
      const result = await saveResponderProfileAction(profile);
      if (!mountedRef.current) return;
      if (!result.ok) {
        setError(result.error || 'Could not save your profile.');
      } else {
        setSuccess(result.message || 'Profile updated.');
        router.refresh();
      }
    } catch (err) {
      console.error('[responder/profile] profile save failed', {
        step: 'saveResponderProfileAction',
        responderId,
        message: err instanceof Error ? err.message : String(err)
      });
      if (mountedRef.current) setError('Could not save your profile.');
    } finally {
      if (mountedRef.current) setSavingProfile(false);
    }
  }

  const isPending = approvalStatus === 'pending';

  return (
    <div className="space-y-4">
      {isPending && (
        <Alert>
          <AlertTitle>Application under review</AlertTitle>
          <AlertDescription>
            Your account is under review. Upload your Driving Licence and Identity Proof (Aadhaar
            or PAN) so we can approve you faster.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert variant="success">
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your responder profile and verification status.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3">
              <span className="text-navy-400">Email</span>
              <span className="font-medium">{email || '—'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-navy-400">Category</span>
              <span className="font-medium">{categoryName || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-navy-400">Approval</span>
              <Badge variant={approvalStatus === 'approved' ? 'success' : isPending ? 'warning' : 'secondary'}>
                {titleCase(approvalStatus)}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-navy-400">Duty status</span>
              {isPending ? (
                <span className="flex items-center gap-1 text-xs font-medium text-navy-500">
                  <Lock className="h-3.5 w-3.5" /> Available after admin approval
                </span>
              ) : (
                <Badge variant="secondary">{titleCase(currentStatus)}</Badge>
              )}
            </div>
          </div>

          <div className="grid gap-4 border-t border-navy-100 pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="profile-name">Full name</Label>
              <Input
                id="profile-name"
                value={profile.fullName}
                onChange={(event) => updateProfile('fullName', event.target.value)}
                disabled={savingProfile || pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-phone">Phone</Label>
              <Input
                id="profile-phone"
                type="tel"
                value={profile.phone}
                onChange={(event) => updateProfile('phone', event.target.value)}
                disabled={savingProfile || pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-vehicle">Vehicle number</Label>
              <Input
                id="profile-vehicle"
                value={profile.vehicleNumber}
                onChange={(event) => updateProfile('vehicleNumber', event.target.value)}
                disabled={savingProfile || pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-license">License number</Label>
              <Input
                id="profile-license"
                value={profile.licenseNo}
                onChange={(event) => updateProfile('licenseNo', event.target.value)}
                disabled={savingProfile || pending}
              />
            </div>
          </div>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={handleSaveProfile} disabled={savingProfile || pending}>
              <Save className="h-4 w-4" /> {savingProfile ? 'Saving…' : 'Save profile'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card id="documents">
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            Upload a clear copy of each document. PDF, JPEG, PNG or WebP up to 5 MB. Files are
            private and only visible to you and admins.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {responderDocumentTypes.map((type) => {
            const document = docs.find((item) => item.type === type);
            const busy = busyType === type || (pending && busyType === type);
            const view = document ?? {
              type,
              required: isRequiredDocumentType(type),
              subtype: null,
              uploaded: false,
              status: 'pending' as const,
              fileName: '',
              uploadedAt: '',
              url: null
            };
            return (
              <div key={type} className="rounded-md border border-navy-100 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {responderDocumentLabels[type]}
                      {type === 'identity_proof' && view.subtype
                        ? ` · ${identityProofSubtypeLabels[view.subtype]}`
                        : ''}
                    </p>
                    <p className="text-xs text-navy-400">
                      {view.fileName ? `${view.fileName} · ${formatDate(view.uploadedAt)}` : 'Not uploaded'}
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
                    <Label htmlFor="identity-subtype" className="text-xs">
                      Identity proof type
                    </Label>
                    <Select
                      value={idSubtype}
                      onValueChange={(value) => {
                        if (value === 'aadhaar' || value === 'pan') setIdSubtype(value);
                      }}
                    >
                      <SelectTrigger id="identity-subtype" className="w-48">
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
                    disabled={pending || busy}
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
        accept={allowedDocumentMimeTypes.join(',')}
        className="hidden"
        onChange={handleFile}
      />

      <p className="flex items-center gap-1.5 text-xs text-navy-400">
        <Upload className="h-3.5 w-3.5" /> Uploaded documents are re-verified by the admin team.
      </p>
    </div>
  );
}
