'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, PauseCircle, RotateCcw, XCircle } from 'lucide-react';
import {
  approveResponderAction,
  reactivateResponderAction,
  rejectResponderAction,
  suspendResponderAction,
  verifyResponderDocumentAction,
  type ResponderActionResult
} from '@/app/admin/responders/actions';
import { StatusBadge } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { useToast } from '@/components/ui/toast';
import { errorFieldValue } from '@/lib/error-fields';
import {
  identityProofSubtypeLabels,
  responderDocumentLabels,
  type IdentityProofSubtype,
  type ResponderDocumentStatus,
  type ResponderDocumentType
} from '@/lib/responder-documents';
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { titleCase } from '@/lib/utils';

export type ResponderDocumentView = {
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
  categoryName: string | null;
  licenseNo: string | null;
  approvalStatus: ApprovalStatus;
  currentStatus: ResponderStatus;
  lastSeenAt: string | null;
  rejectionReason: string | null;
  stationAddress: string | null;
  requiredDocsUploaded: number;
  requiredDocsTotal: number;
  documents: ResponderDocumentView[];
  trips: ResponderTripView[];
};

type ModerationAction = 'approve' | 'reject' | 'suspend' | 'reactivate';
type ReasonDialog =
  | { kind: 'responder' }
  | { kind: 'document'; documentType: ResponderDocumentType }
  | null;

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Never';
}

export function ResponderDetail({ data }: { data: ResponderDetailData }) {
  const [error, setError] = useState<string | null>(null);
  const [reasonDialog, setReasonDialog] = useState<ReasonDialog>(null);
  const [reason, setReason] = useState('');
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  function logClientFailure(step: string, err: unknown) {
    console.error('[admin/responders/[id]] failure', {
      step,
      id: data.id,
      message: err instanceof Error ? err.message : String(err),
      code: errorFieldValue(err, 'code'),
      details: errorFieldValue(err, 'details'),
      hint: errorFieldValue(err, 'hint')
    });
  }

  function runModeration(action: ModerationAction, rejectReason?: string) {
    setError(null);
    const key = `moderation:${action}`;
    setPendingKey(key);

    startTransition(async () => {
      try {
        let result: ResponderActionResult;
        if (action === 'approve') result = await approveResponderAction(data.id);
        else if (action === 'reject') result = await rejectResponderAction(data.id, rejectReason ?? '');
        else if (action === 'suspend') result = await suspendResponderAction(data.id);
        else result = await reactivateResponderAction(data.id);

        if (!result.ok) {
          setError(result.error);
          toast({ title: 'Action failed', description: result.error, variant: 'error' });
          return;
        }
        if (result.auditWarning) {
          setError(result.message);
          toast({ title: 'Updated with warning', description: result.message, variant: 'default' });
        } else {
          setError(null);
          toast({ title: 'Responder updated', description: result.message, variant: 'success' });
        }
        router.refresh();
      } catch (err) {
        logClientFailure(`moderation.${action}`, err);
        const message = 'Could not update the responder.';
        setError(message);
        toast({ title: 'Action failed', description: message, variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  function runDocumentVerification(
    documentType: ResponderDocumentType,
    status: 'verified' | 'rejected',
    rejectReason?: string
  ) {
    setError(null);
    const key = `document:${documentType}:${status}`;
    setPendingKey(key);

    startTransition(async () => {
      try {
        const result = await verifyResponderDocumentAction({
          responderId: data.id,
          documentType,
          status,
          reason: rejectReason
        });
        if (!result.ok) {
          setError(result.error);
          toast({ title: 'Action failed', description: result.error, variant: 'error' });
          return;
        }
        if (result.auditWarning) {
          setError(result.message);
          toast({ title: 'Updated with warning', description: result.message, variant: 'default' });
        } else {
          setError(null);
          toast({ title: 'Document updated', description: result.message, variant: 'success' });
        }
        router.refresh();
      } catch (err) {
        logClientFailure(`document.${documentType}.${status}`, err);
        const message = 'Could not update the document.';
        setError(message);
        toast({ title: 'Action failed', description: message, variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  function submitReason() {
    if (!reasonDialog) return;
    const value = reason.trim();
    if (value.length < 3) {
      toast({ title: 'Action failed', description: 'Enter a rejection reason', variant: 'error' });
      return;
    }
    const target = reasonDialog;
    setReasonDialog(null);
    setReason('');
    if (target.kind === 'responder') runModeration('reject', value);
    else runDocumentVerification(target.documentType, 'rejected', value);
  }

  const busy = (key: string) => pendingKey === key;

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
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="default"
            disabled={data.approvalStatus === 'pending' && data.requiredDocsUploaded < data.requiredDocsTotal}
            title={
              data.requiredDocsUploaded < data.requiredDocsTotal
                ? 'Driving Licence and Identity Proof (Aadhaar or PAN) are required before approval.'
                : undefined
            }
            aria-busy={busy('moderation:approve')}
            onClick={() => runModeration('approve')}
          >
            <CheckCircle2 className="h-4 w-4" /> {busy('moderation:approve') ? 'Approving…' : 'Approve'}
          </Button>
          {data.approvalStatus === 'pending' && data.requiredDocsUploaded < data.requiredDocsTotal && (
            <p className="text-xs text-navy-400">
              Upload Driving Licence and Identity Proof to approve.
            </p>
          )}
          <Button
            type="button"
            variant="emergency"
            onClick={() => {
              setReason('');
              setReasonDialog({ kind: 'responder' });
            }}
          >
            <XCircle className="h-4 w-4" /> Reject
          </Button>
          <Button type="button" variant="outline" aria-busy={busy('moderation:suspend')} onClick={() => runModeration('suspend')}>
            <PauseCircle className="h-4 w-4" /> {busy('moderation:suspend') ? 'Suspending…' : 'Suspend'}
          </Button>
          <Button type="button" variant="outline" aria-busy={busy('moderation:reactivate')} onClick={() => runModeration('reactivate')}>
            <RotateCcw className="h-4 w-4" /> {busy('moderation:reactivate') ? 'Reactivating…' : 'Reactivate'}
          </Button>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-navy-100 bg-white p-5">
          <h2 className="text-lg font-bold">Profile</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Name</dt>
              <dd className="font-medium">{data.fullName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Email</dt>
              <dd className="font-medium">{data.email || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Phone</dt>
              <dd className="font-medium">{data.phone || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Category</dt>
              <dd className="font-medium">{data.categoryName || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Vehicle</dt>
              <dd className="font-medium">{data.vehicleNumber}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Station</dt>
              <dd className="font-medium">{data.stationAddress || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Licence no.</dt>
              <dd className="font-medium">{data.licenseNo || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Approval</dt>
              <dd className="font-medium">{titleCase(data.approvalStatus)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Current status</dt>
              <dd className="font-medium">{titleCase(data.currentStatus)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-400">Last seen</dt>
              <dd className="font-medium">{formatDate(data.lastSeenAt)}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-navy-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Documents</h2>
            <p className="text-sm text-navy-400">
              Required documents: {data.requiredDocsUploaded}/{data.requiredDocsTotal} uploaded
            </p>
          </div>
          <p className="mt-1 text-sm text-navy-400">Private files open through a one-hour signed link.</p>
          <div className="mt-4 divide-y divide-navy-100">
            {data.documents.map((document) => {
              const verifyKey = `document:${document.type}:verify`;
              const rejectKey = `document:${document.type}:rejected`;
              const canReview = document.uploaded && document.status === 'pending';
              return (
                <div key={document.type} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {responderDocumentLabels[document.type]}
                      {document.type === 'identity_proof' && document.subtype
                        ? ` · ${identityProofSubtypeLabels[document.subtype]}`
                        : ''}
                      {!document.required && (
                        <span className="ml-2 text-xs font-normal text-navy-400">(optional)</span>
                      )}
                    </p>
                    <p className="text-xs text-navy-400">
                      {document.uploaded
                        ? `${document.fileName} · ${formatDate(document.uploadedAt)}`
                        : document.required
                          ? 'Required'
                          : 'Optional'}
                    </p>
                    {document.reason && <p className="mt-1 text-xs text-emergency-700">{document.reason}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {!document.uploaded && document.required ? (
                      <Badge variant="warning">Not uploaded</Badge>
                    ) : (
                      <Badge
                        variant={
                          !document.uploaded
                            ? 'secondary'
                            : document.status === 'verified'
                              ? 'success'
                              : document.status === 'rejected'
                                ? 'emergency'
                                : 'warning'
                        }
                      >
                        {!document.uploaded
                          ? 'Not uploaded'
                          : document.status === 'pending'
                            ? 'Uploaded'
                            : titleCase(document.status)}
                      </Badge>
                    )}
                    {document.url && (
                      <Button asChild variant="ghost" size="sm">
                        <a href={document.url} target="_blank" rel="noreferrer">
                          View
                        </a>
                      </Button>
                    )}
                    {canReview && (
                      <>
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          aria-busy={busy(verifyKey)}
                          onClick={() => runDocumentVerification(document.type, 'verified')}
                        >
                          {busy(verifyKey) ? '…' : 'Verify'}
                        </Button>
                        <Button
                          type="button"
                          variant="emergency"
                          size="sm"
                          aria-busy={busy(rejectKey)}
                          onClick={() => {
                            setReason('');
                            setReasonDialog({ kind: 'document', documentType: document.type });
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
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
          <div className="space-y-3">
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
              <Button type="button" variant="emergency" onClick={submitReason}>
                {pendingKey ? 'Saving…' : 'Confirm rejection'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
