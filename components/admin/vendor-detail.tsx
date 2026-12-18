'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, CheckCircle2, Copy, PauseCircle, RotateCcw, XCircle } from 'lucide-react';
import {
  adminResetVendorPasswordAction,
  approveVendorAction,
  reactivateVendorAction,
  rejectVendorAction,
  suspendVendorAction,
  verifyVendorDocumentAction,
  type VendorActionResult
} from '@/app/admin/vendors/actions';
import { StatusBadge } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import type {
  ApprovalStatus,
  BookingStatus,
  ResponderStatus
} from '@/lib/supabase/types';
import {
  identityProofSubtypeLabels,
  vendorDocumentLabels,
  type IdentityProofSubtype,
  type VendorDocumentStatus,
  type VendorDocumentType
} from '@/lib/vendor-documents';
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils';

export type VendorDocumentView = {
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

export type VendorAmbulanceView = {
  id: string;
  vehicleNumber: string;
  model: string | null;
  categoryName: string | null;
  availability: ResponderStatus;
  verificationStatus: ApprovalStatus;
  isActive: boolean;
  rejectionReason: string | null;
  driverName: string | null;
};

export type VendorBookingView = {
  id: string;
  trackingToken: string;
  status: BookingStatus;
  customerName: string;
  pickupAddress: string;
  estimatedFare: number;
  createdAt: string;
  completedAt: string | null;
};

export type VendorDetailSection = 'ambulances' | 'bookings' | 'earnings' | 'documents';

export type VendorDetailData = {
  id: string;
  businessName: string;
  ownerName: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  gstNo: string | null;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  registeredAt: string;
  requiredDocsUploaded: number;
  requiredDocsTotal: number;
  documents: VendorDocumentView[];
  documentsSummary: string;
  ambulances: VendorAmbulanceView[];
  bookings: VendorBookingView[];
  earnings: {
    totalPaid: number;
    totalBookings: number;
    completedTrips: number;
  };
  // Step label for each extra section that failed to load; the core vendor
  // data always renders and each failed section shows an inline warning.
  sectionErrors?: Partial<Record<VendorDetailSection, string>>;
};

type ModerationAction = 'approve' | 'reject' | 'suspend' | 'reactivate';
type ReasonDialog =
  | { kind: 'vendor' }
  | { kind: 'document'; documentType: VendorDocumentType }
  | null;

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Never';
}

function SectionLoadWarning({ section, step }: { section: string; step: string }) {
  return (
    <Alert variant="emergency" className="mb-3">
      <AlertDescription>
        This section could not be loaded ({section}). Step: {step}
      </AlertDescription>
    </Alert>
  );
}

function verificationVariant(status: ApprovalStatus): 'success' | 'warning' | 'secondary' | 'emergency' {
  if (status === 'approved') return 'success';
  if (status === 'pending') return 'warning';
  if (status === 'rejected') return 'emergency';
  return 'secondary';
}

export function VendorDetail({ data }: { data: VendorDetailData }) {
  const [error, setError] = useState<string | null>(null);
  const [reasonDialog, setReasonDialog] = useState<ReasonDialog>(null);
  const [reason, setReason] = useState('');
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [resetCredentials, setResetCredentials] = useState<{ email: string; password: string } | null>(null);
  const [resetCopied, setResetCopied] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  function logClientFailure(step: string, err: unknown) {
    console.error('[admin/vendors/[id]] failure', {
      step,
      id: data.id,
      message: err instanceof Error ? err.message : String(err),
      code: errorFieldValue(err, 'code'),
      details: errorFieldValue(err, 'details'),
      hint: errorFieldValue(err, 'hint')
    });
  }

  function handleResult(result: VendorActionResult, successTitle: string) {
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
      toast({ title: successTitle, description: result.message, variant: 'success' });
    }
    router.refresh();
  }

  function runModeration(action: ModerationAction, rejectReason?: string) {
    setError(null);
    const key = `moderation:${action}`;
    setPendingKey(key);

    startTransition(async () => {
      try {
        let result: VendorActionResult;
        if (action === 'approve') result = await approveVendorAction(data.id);
        else if (action === 'reject') result = await rejectVendorAction(data.id, rejectReason ?? '');
        else if (action === 'suspend') result = await suspendVendorAction(data.id);
        else result = await reactivateVendorAction(data.id);

        handleResult(result, 'Vendor updated');
      } catch (err) {
        logClientFailure(`moderation.${action}`, err);
        const message = 'Could not update the vendor.';
        setError(message);
        toast({ title: 'Action failed', description: message, variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  function runDocumentVerification(
    documentType: VendorDocumentType,
    status: 'verified' | 'rejected',
    rejectReason?: string
  ) {
    setError(null);
    const key = `document:${documentType}:${status}`;
    setPendingKey(key);

    startTransition(async () => {
      try {
        const result = await verifyVendorDocumentAction({
          vendorId: data.id,
          documentType,
          status,
          reason: rejectReason
        });
        handleResult(result, 'Document updated');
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

  function runResetPassword() {
    setError(null);
    setPendingKey('reset_password');
    startTransition(async () => {
      try {
        const result = await adminResetVendorPasswordAction(data.id);
        if (!result.ok) {
          setError(result.message);
          toast({ title: 'Reset failed', description: result.message, variant: 'error' });
          return;
        }
        setResetCredentials(result.credentials);
        setResetCopied(false);
        toast({
          title: 'Password reset',
          description: result.message,
          variant: result.auditWarning ? 'default' : 'success'
        });
      } catch (err) {
        logClientFailure('reset_password', err);
        const message = 'Could not reset the password.';
        setError(message);
        toast({ title: 'Reset failed', description: message, variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  async function copyResetCredentials() {
    if (!resetCredentials) return;
    const text = `Email: ${resetCredentials.email}\nPassword: ${resetCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setResetCopied(true);
      window.setTimeout(() => setResetCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Select the credentials and copy them manually.', variant: 'error' });
    }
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
    if (target.kind === 'vendor') runModeration('reject', value);
    else runDocumentVerification(target.documentType, 'rejected', value);
  }

  const busy = (key: string) => pendingKey === key;
  const canApprove = data.requiredDocsUploaded >= data.requiredDocsTotal;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/vendors">
              <ArrowLeft className="h-4 w-4" /> Back to vendors
            </Link>
          </Button>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{data.businessName}</h1>
          <p className="mt-1 text-sm text-navy-400">
            {data.ownerName} · Registered {formatDate(data.registeredAt)}
          </p>
        </div>
        <Badge variant={verificationVariant(data.approvalStatus)}>{titleCase(data.approvalStatus)}</Badge>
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

      {resetCredentials && (
        <Card>
          <CardHeader>
            <CardTitle>New temporary password</CardTitle>
            <CardDescription>
              Shown only once — share it with the vendor. They sign in at /vendor/login.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Alert variant="emergency">
              <AlertDescription>Shown only once. Store these credentials securely.</AlertDescription>
            </Alert>
            <div className="rounded-lg border border-navy-100 bg-surface p-4 font-mono text-sm">
              <p>
                <span className="text-navy-400">Email: </span>
                {resetCredentials.email}
              </p>
              <p>
                <span className="text-navy-400">Password: </span>
                {resetCredentials.password}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void copyResetCredentials()}>
              {resetCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {resetCopied ? 'Copied' : 'Copy credentials'}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Moderation</CardTitle>
          <CardDescription>Changes are audit logged and visible to the vendor.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="default"
              disabled={!canApprove || busy('moderation:approve')}
              title={
                canApprove
                  ? undefined
                  : 'Identity Proof (Aadhaar or PAN) must be uploaded before approval.'
              }
              aria-busy={busy('moderation:approve')}
              onClick={() => runModeration('approve')}
            >
              <CheckCircle2 className="h-4 w-4" /> {busy('moderation:approve') ? 'Approving…' : 'Approve'}
            </Button>
            {!canApprove && (
              <p className="text-xs text-navy-400">
                Identity Proof upload required to approve.
              </p>
            )}
            <Button
              type="button"
              variant="emergency"
              onClick={() => {
                setReason('');
                setReasonDialog({ kind: 'vendor' });
              }}
            >
              <XCircle className="h-4 w-4" /> Reject
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-busy={busy('moderation:suspend')}
              onClick={() => runModeration('suspend')}
            >
              <PauseCircle className="h-4 w-4" /> {busy('moderation:suspend') ? 'Suspending…' : 'Suspend'}
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-busy={busy('moderation:reactivate')}
              onClick={() => runModeration('reactivate')}
            >
              <RotateCcw className="h-4 w-4" /> {busy('moderation:reactivate') ? 'Reactivating…' : 'Reactivate'}
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-busy={busy('reset_password')}
              onClick={runResetPassword}
            >
              {busy('reset_password') ? 'Resetting…' : 'Reset password'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Business info</CardTitle>
            <CardDescription>Registration details provided by the vendor.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">Business name</dt>
                <dd className="font-medium">{data.businessName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">Owner</dt>
                <dd className="font-medium">{data.ownerName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">Phone</dt>
                <dd className="font-medium">{data.phone || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">Email</dt>
                <dd className="font-medium">{data.email || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">City</dt>
                <dd className="font-medium">{data.city || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">Address</dt>
                <dd className="text-right font-medium">{data.address || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-400">GST no.</dt>
                <dd className="font-medium">{data.gstNo || '—'}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle>Documents</CardTitle>
              <CardDescription>
                Required documents: {data.requiredDocsUploaded}/{data.requiredDocsTotal} uploaded ·{' '}
                {data.documentsSummary}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {data.sectionErrors?.documents && (
              <SectionLoadWarning section="documents" step={data.sectionErrors.documents} />
            )}
            <p className="mb-3 text-xs text-navy-400">
              Private files open through a one-hour signed link.
            </p>
            <div className="divide-y divide-navy-100">
              {data.documents.map((document) => {
                const verifyKey = `document:${document.type}:verified`;
                const rejectKey = `document:${document.type}:rejected`;
                const canReview = document.uploaded && document.status === 'pending';
                return (
                  <div
                    key={document.type}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {vendorDocumentLabels[document.type]}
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
                      {document.reason && (
                        <p className="mt-1 text-xs text-emergency-700">{document.reason}</p>
                      )}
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
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Fleet</CardTitle>
          <CardDescription>Ambulances registered under this vendor.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.sectionErrors?.ambulances && (
            <SectionLoadWarning section="fleet" step={data.sectionErrors.ambulances} />
          )}
          {data.ambulances.length === 0 ? (
            <p className="text-sm text-navy-400">No ambulances registered yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Driver</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.ambulances.map((ambulance) => (
                  <TableRow key={ambulance.id}>
                    <TableCell>
                      <span className="block font-semibold">{ambulance.vehicleNumber}</span>
                      {ambulance.model && (
                        <span className="block text-xs text-navy-400">{ambulance.model}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">{ambulance.categoryName || '—'}</TableCell>
                    <TableCell className="text-sm">{ambulance.driverName || '—'}</TableCell>
                    <TableCell>
                      <Badge variant={verificationVariant(ambulance.verificationStatus)}>
                        {titleCase(ambulance.verificationStatus)}
                      </Badge>
                      {ambulance.rejectionReason && (
                        <p className="mt-1 max-w-48 text-xs text-emergency-700">
                          {ambulance.rejectionReason}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{titleCase(ambulance.availability)}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={ambulance.isActive ? 'success' : 'secondary'}>
                        {ambulance.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Bookings handled</CardTitle>
            <CardDescription>Trips assigned to this vendor.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.sectionErrors?.bookings && (
              <SectionLoadWarning section="bookings" step={data.sectionErrors.bookings} />
            )}
            {data.bookings.length === 0 ? (
              <p className="text-sm text-navy-400">No bookings assigned yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Fare</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.bookings.map((booking) => (
                    <TableRow key={booking.id}>
                      <TableCell>
                        <Link
                          className="font-mono text-xs font-semibold hover:underline"
                          href={`/admin/bookings/${booking.id}`}
                        >
                          {booking.trackingToken.slice(0, 8)}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <span className="block text-sm font-medium">{booking.customerName}</span>
                        <span className="block max-w-48 truncate text-xs text-navy-400">
                          {booking.pickupAddress}
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={booking.status} />
                      </TableCell>
                      <TableCell className="text-sm">{formatCurrency(booking.estimatedFare)}</TableCell>
                      <TableCell className="text-xs text-navy-400">
                        {formatDateTime(booking.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Earnings summary</CardTitle>
            <CardDescription>Paid bookings handled by this vendor.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.sectionErrors?.earnings && (
              <SectionLoadWarning section="earnings" step={data.sectionErrors.earnings} />
            )}
            <dl className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-navy-400">Total bookings</dt>
                <dd className="text-2xl font-bold">{data.earnings.totalBookings}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-navy-400">Completed trips</dt>
                <dd className="text-2xl font-bold">{data.earnings.completedTrips}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-navy-400">Amount paid (platform)</dt>
                <dd className="text-2xl font-bold text-emerald-700">
                  {formatCurrency(data.earnings.totalPaid)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={Boolean(reasonDialog)}
        onOpenChange={(open) => !open && setReasonDialog(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Provide a reason</DialogTitle>
            <DialogDescription>
              {reasonDialog?.kind === 'vendor'
                ? 'The vendor will see this reason on their status page.'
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
