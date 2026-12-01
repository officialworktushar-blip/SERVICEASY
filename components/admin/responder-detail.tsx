'use client';

import { useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, FileText, PauseCircle, RotateCcw, XCircle } from 'lucide-react';
import {
  moderateResponderAction,
  verifyResponderDocumentAction
} from '@/app/admin/responders/actions';
import { StatusBadge } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  responderDocumentLabels,
  type ResponderDocumentStatus,
  type ResponderDocumentType
} from '@/lib/responder-documents';
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { titleCase } from '@/lib/utils';

export type ResponderDocumentView = {
  type: ResponderDocumentType;
  status: ResponderDocumentStatus;
  fileName: string;
  uploadedAt: string;
  uploaded: boolean;
  reason?: string;
  url: string | null;
};

export type ResponderTripView = {
  id: string;
  status: string;
  createdAt: string;
  pickupAddress: string;
  distanceKm: number;
  estimatedFare: number;
};

export type ResponderDetailData = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  vehicleNumber: string;
  licenseNo: string | null;
  categoryName: string | null;
  approvalStatus: ApprovalStatus;
  currentStatus: ResponderStatus;
  lastSeenAt: string | null;
  rejectionReason: string | null;
  documents: ResponderDocumentView[];
  trips: ResponderTripView[];
};

type ReasonDialog =
  | { kind: 'responder' }
  | { kind: 'document'; documentType: ResponderDocumentType }
  | null;

const documentStatusVariant: Record<ResponderDocumentStatus, 'warning' | 'success' | 'emergency'> = {
  pending: 'warning',
  verified: 'success',
  rejected: 'emergency'
};

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Never';
}

export function ResponderDetail({ data }: { data: ResponderDetailData }) {
  const [error, setError] = useState<string | null>(null);
  const [reasonDialog, setReasonDialog] = useState<ReasonDialog>(null);
  const [reason, setReason] = useState('');
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  function runModeration(action: 'approve' | 'reject' | 'suspend' | 'reactivate', rejectReason?: string) {
    setError(null);
    const form = new FormData();
    form.set('id', data.id);
    form.set('action', action);
    if (rejectReason) form.set('reason', rejectReason);

    startTransition(async () => {
      try {
        const result = await moderateResponderAction(form);
        if (!result.ok) {
          const message = result.error || 'Could not update the responder.';
          setError(message);
          toast({ title: 'Action failed', description: message, variant: 'error' });
          return;
        }
        if (result.auditWarning && result.message) {
          setError(result.message);
          toast({ title: 'Updated with warning', description: result.message, variant: 'default' });
        } else {
          toast({ title: 'Responder updated', description: result.message, variant: 'success' });
        }
        router.refresh();
      } catch (err) {
        console.error('[admin/responders/[id]] moderation failed', err);
        setError('Could not update the responder. Please try again.');
        toast({ title: 'Action failed', description: 'Could not update the responder.', variant: 'error' });
      }
    });
  }

  function runDocumentVerification(
    documentType: ResponderDocumentType,
    status: 'verified' | 'rejected',
    rejectReason?: string
  ) {
    setError(null);
    const form = new FormData();
    form.set('responderId', data.id);
    form.set('documentType', documentType);
    form.set('status', status);
    if (rejectReason) form.set('reason', rejectReason);

    startTransition(async () => {
      try {
        const result = await verifyResponderDocumentAction(form);
        if (!result.ok) {
          const message = result.error || 'Could not update the document.';
          setError(message);
          toast({ title: 'Action failed', description: message, variant: 'error' });
          return;
        }
        if (result.auditWarning && result.message) {
          setError(result.message);
          toast({ title: 'Updated with warning', description: result.message, variant: 'default' });
        } else {
          toast({ title: 'Document updated', description: result.message, variant: 'success' });
        }
        router.refresh();
      } catch (err) {
        console.error('[admin/responders/[id]] document action failed', err);
        setError('Could not update the document. Please try again.');
        toast({ title: 'Action failed', description: 'Could not update the document.', variant: 'error' });
      }
    });
  }

  function submitReason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reasonDialog) return;
    if (reasonDialog.kind === 'responder') {
      runModeration('reject', reason);
    } else {
      runDocumentVerification(reasonDialog.documentType, 'rejected', reason);
    }
    setReasonDialog(null);
    setReason('');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/responders">
              <ArrowLeft className="h-4 w-4" /> Back to responders
            </Link>
          </Button>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{data.fullName}</h1>
          <p className="mt-1 text-sm text-navy-400">
            {data.vehicleNumber} · {data.categoryName || 'No category'} · Last seen {formatDate(data.lastSeenAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={data.approvalStatus === 'approved' ? 'success' : data.approvalStatus === 'pending' ? 'warning' : data.approvalStatus === 'rejected' ? 'emergency' : 'secondary'}>
            {titleCase(data.approvalStatus)}
          </Badge>
          <StatusBadge status={data.currentStatus} />
        </div>
      </div>

      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {data.rejectionReason && (
        <Alert variant="emergency">
          <AlertDescription>Rejection reason: {data.rejectionReason}</AlertDescription>
        </Alert>
      )}

      <section className="rounded-lg border border-navy-100 bg-white p-5">
        <h2 className="text-lg font-bold">Moderation</h2>
        <p className="mt-1 text-sm text-navy-400">Changes are audit logged and visible to the responder.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="default" onClick={() => runModeration('approve')} disabled={pending}>
            <CheckCircle2 className="h-4 w-4" /> Approve
          </Button>
          <Button variant="emergency" onClick={() => setReasonDialog({ kind: 'responder' })} disabled={pending}>
            <XCircle className="h-4 w-4" /> Reject
          </Button>
          <Button variant="outline" onClick={() => runModeration('suspend')} disabled={pending}>
            <PauseCircle className="h-4 w-4" /> Suspend
          </Button>
          <Button variant="outline" onClick={() => runModeration('reactivate')} disabled={pending}>
            <RotateCcw className="h-4 w-4" /> Reactivate
          </Button>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-navy-100 bg-white p-5">
          <h2 className="text-lg font-bold">Profile</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Phone</dt>
              <dd className="font-medium">{data.phone || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Email</dt>
              <dd className="font-medium">{data.email || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Vehicle</dt>
              <dd className="font-medium">{data.vehicleNumber}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Licence no.</dt>
              <dd className="font-medium">{data.licenseNo || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Current status</dt>
              <dd className="font-medium">{titleCase(data.currentStatus)}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-navy-100 bg-white p-5">
          <h2 className="text-lg font-bold">Documents</h2>
          <p className="mt-1 text-sm text-navy-400">Private files open through a one-hour signed link.</p>
          <div className="mt-4 space-y-3">
            {data.documents.map((document) => (
              <div key={document.type} className="rounded-md border border-navy-100 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{responderDocumentLabels[document.type]}</p>
                    <p className="text-xs text-navy-400">
                      {document.fileName} · Uploaded {formatDate(document.uploadedAt)}
                    </p>
                  </div>
                  <Badge variant={documentStatusVariant[document.status]}>{titleCase(document.status)}</Badge>
                </div>
                {document.reason && <p className="mt-2 text-xs text-emergency-700">{document.reason}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {document.url && (
                    <Button asChild variant="outline" size="sm">
                      <a href={document.url} target="_blank" rel="noreferrer">
                        <FileText className="h-4 w-4" /> View
                      </a>
                    </Button>
                  )}
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => runDocumentVerification(document.type, 'verified')}
                    disabled={pending || !document.uploaded}
                  >
                    Verify
                  </Button>
                  <Button
                    variant="emergency"
                    size="sm"
                    onClick={() => setReasonDialog({ kind: 'document', documentType: document.type })}
                    disabled={pending || !document.uploaded}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
            {data.documents.every((document) => !document.uploaded) && (
              <p className="text-sm text-navy-400">No documents uploaded yet.</p>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-lg border border-navy-100 bg-white">
        <div className="border-b border-navy-100 p-5">
          <h2 className="text-lg font-bold">Trip history</h2>
          <p className="mt-1 text-sm text-navy-400">Bookings assigned to this responder.</p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Booking</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Pickup</TableHead>
              <TableHead>Distance</TableHead>
              <TableHead>Fare</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.trips.map((trip) => (
              <TableRow key={trip.id}>
                <TableCell className="font-mono text-xs">{trip.id.slice(0, 8)}</TableCell>
                <TableCell>
                  <StatusBadge status={trip.status} />
                </TableCell>
                <TableCell className="max-w-xs truncate text-sm">{trip.pickupAddress}</TableCell>
                <TableCell>{trip.distanceKm} km</TableCell>
                <TableCell>₹{trip.estimatedFare}</TableCell>
                <TableCell className="text-xs text-navy-400">{formatDate(trip.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data.trips.length === 0 && <p className="p-8 text-center text-sm text-navy-400">No trips yet.</p>}
      </section>

      <Dialog open={Boolean(reasonDialog)} onOpenChange={(open) => !open && setReasonDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Provide a reason</DialogTitle>
            <DialogDescription>
              {reasonDialog?.kind === 'responder'
                ? 'The responder will see this reason on their status page.'
                : 'The rejection reason will appear next to the document.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReason} className="space-y-3" noValidate>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explain what needs to be fixed"
              rows={4}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReasonDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending || reason.trim().length < 3}>
                {pending ? 'Saving…' : 'Confirm rejection'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
