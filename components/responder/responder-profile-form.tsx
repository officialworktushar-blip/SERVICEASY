'use client';

import { useEffect, useRef, useState, useTransition, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileText, Upload, XCircle } from 'lucide-react';
import { saveResponderDocumentAction } from '@/app/responder/profile/actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createClient } from '@/lib/supabase/client';
import {
  responderDocumentLabels,
  responderDocumentTypes,
  type ResponderDocumentStatus,
  type ResponderDocumentType
} from '@/lib/responder-documents';
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { titleCase } from '@/lib/utils';

export type ProfileDocumentView = {
  type: ResponderDocumentType;
  status: ResponderDocumentStatus;
  fileName: string;
  uploadedAt: string;
  reason?: string;
  url: string | null;
};

const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const maxFileSize = 5 * 1024 * 1024;

const statusVariant: Record<ResponderDocumentStatus, 'warning' | 'success' | 'emergency'> = {
  pending: 'warning',
  verified: 'success',
  rejected: 'emergency'
};

function formatDate(value: string) {
  return value ? new Date(value).toLocaleString() : 'Not uploaded';
}

export function ResponderProfileForm({
  fullName,
  phone,
  vehicleNumber,
  licenseNo,
  categoryName,
  approvalStatus,
  currentStatus,
  documents
}: {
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
  const [busyType, setBusyType] = useState<ResponderDocumentType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function handleFile(type: ResponderDocumentType, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setSuccess(null);
    if (!allowedMimeTypes.includes(file.type)) {
      setError('Upload a PDF, JPEG, PNG or WebP file.');
      return;
    }
    if (file.size > maxFileSize) {
      setError('Files must be 5 MB or smaller.');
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

      const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
      const path = `${user.id}/${type}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from('responder-documents')
        .upload(path, file, { contentType: file.type, upsert: true });

      if (!mountedRef.current) return;
      if (uploadError) {
        setError('Could not upload the file. Check the storage policy and try again.');
        setBusyType(null);
        return;
      }

      const data = new FormData();
      data.set('documentType', type);
      data.set('path', path);
      data.set('fileName', safeName);

      startTransition(async () => {
        try {
          const result = await saveResponderDocumentAction(data);
          if (!mountedRef.current) return;
          if (!result.ok) setError(result.error || 'Could not save the document record.');
          else setSuccess(result.message || 'Document uploaded.');
          router.refresh();
        } catch {
          if (mountedRef.current) setError('Could not save the document record.');
        } finally {
          if (mountedRef.current) setBusyType(null);
        }
      });
    } catch {
      if (mountedRef.current) {
        setError('Could not upload the file. Please try again.');
        setBusyType(null);
      }
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{fullName}</CardTitle>
          <CardDescription>Your responder profile and verification status.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <span className="text-navy-400">Phone</span>
            <span className="font-medium">{phone || '—'}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-navy-400">Vehicle</span>
            <span className="font-medium">{vehicleNumber}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-navy-400">Licence no.</span>
            <span className="font-medium">{licenseNo || '—'}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-navy-400">Category</span>
            <span className="font-medium">{categoryName || '—'}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-navy-400">Approval</span>
            <Badge variant={approvalStatus === 'approved' ? 'success' : approvalStatus === 'pending' ? 'warning' : 'secondary'}>
              {titleCase(approvalStatus)}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-navy-400">Duty status</span>
            <Badge variant="secondary">{titleCase(currentStatus)}</Badge>
          </div>
        </CardContent>
      </Card>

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
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            Upload a clear copy of each document. PDF, JPEG, PNG or WebP up to 5 MB. Files are private and only visible to you and admins.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {responderDocumentTypes.map((type) => {
            const document = documents.find((item) => item.type === type);
            const busy = busyType === type || (pending && busyType === type);
            return (
              <div key={type} className="rounded-md border border-navy-100 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{responderDocumentLabels[type]}</p>
                    <p className="text-xs text-navy-400">
                      {document?.fileName
                        ? `${document.fileName} · ${formatDate(document.uploadedAt)}`
                        : 'Not uploaded'}
                    </p>
                  </div>
                  <Badge variant={statusVariant[document?.status ?? 'pending']}>
                    {titleCase(document?.status ?? 'pending')}
                  </Badge>
                </div>
                {document?.reason && <p className="mt-2 text-xs text-emergency-700">{document.reason}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <div className="space-y-2">
                    <Label htmlFor={`upload-${type}`} className="text-xs">
                      {document ? 'Replace file' : 'Upload file'}
                    </Label>
                    <Input
                      id={`upload-${type}`}
                      type="file"
                      accept={allowedMimeTypes.join(',')}
                      onChange={(event) => handleFile(type, event)}
                      disabled={pending || busy}
                    />
                  </div>
                  {document?.url && (
                    <Button asChild variant="outline" size="sm">
                      <a href={document.url} target="_blank" rel="noreferrer">
                        <FileText className="h-4 w-4" /> View
                      </a>
                    </Button>
                  )}
                  {busy && <span className="text-xs text-navy-400">Uploading…</span>}
                  {document?.status === 'verified' && (
                    <span className="flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" /> Verified
                    </span>
                  )}
                  {document?.status === 'rejected' && (
                    <span className="flex items-center gap-1 text-xs text-emergency-700">
                      <XCircle className="h-4 w-4" /> Needs attention
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <p className="flex items-center gap-1.5 text-xs text-navy-400">
        <Upload className="h-3.5 w-3.5" /> Uploaded documents are re-verified by the admin team.
      </p>
    </div>
  );
}
