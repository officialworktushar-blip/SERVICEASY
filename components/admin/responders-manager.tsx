'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import {
  approveResponderAction,
  reactivateResponderAction,
  rejectResponderAction,
  suspendResponderAction,
  type ResponderActionResult
} from '@/app/admin/responders/actions';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { requiredDocumentTypes } from '@/lib/responder-documents';
import { approvalStatusValues } from '@/lib/enums';
import { errorFieldValue } from '@/lib/error-fields';
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { cn, titleCase } from '@/lib/utils';

export type ResponderListItem = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  vehicleNumber: string;
  categoryName: string | null;
  approvalStatus: ApprovalStatus;
  status: ResponderStatus;
  registeredAt: string;
  lastSeenAt: string | null;
  requiredDocsUploaded: number;
};

type ResponderTab = 'all' | ApprovalStatus;
type ModerationAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

const tabs: ResponderTab[] = ['all', ...approvalStatusValues];

const approvalVariant: Record<ApprovalStatus, 'warning' | 'success' | 'secondary' | 'emergency'> = {
  pending: 'warning',
  approved: 'success',
  suspended: 'secondary',
  rejected: 'emergency'
};

function isTab(value: string): value is ResponderTab {
  return tabs.some((tab) => tab === value);
}

export function RespondersManager({
  responders,
  error,
  initialStatus = 'all'
}: {
  responders: ResponderListItem[];
  error?: string | null;
  initialStatus?: ResponderTab;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<ResponderTab>(initialStatus);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ResponderListItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const result: Record<ResponderTab, number> = {
      all: responders.length,
      pending: 0,
      approved: 0,
      suspended: 0,
      rejected: 0
    };
    responders.forEach((responder) => {
      result[responder.approvalStatus] += 1;
    });
    return result;
  }, [responders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return responders;
    return responders.filter((responder) =>
      [responder.fullName, responder.email ?? '', responder.phone ?? '', responder.vehicleNumber, responder.categoryName ?? ''].some((value) =>
        value.toLowerCase().includes(query)
      )
    );
  }, [responders, search]);

  function onTabChange(value: string) {
    if (!isTab(value)) return;
    setActiveTab(value);
    const params = new URLSearchParams(window.location.search);
    if (value === 'all') params.delete('status');
    else params.set('status', value);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function runAction(responder: ResponderListItem, action: ModerationAction, reason?: string) {
    const responderId = responder.id;
    const key = `${responderId}:${action}`;
    setPendingKey(key);

    startTransition(async () => {
      try {
        let result: ResponderActionResult;
        if (action === 'approve') result = await approveResponderAction(responderId);
        else if (action === 'reject') result = await rejectResponderAction(responderId, reason ?? '');
        else if (action === 'suspend') result = await suspendResponderAction(responderId);
        else result = await reactivateResponderAction(responderId);

        if (!result.ok) {
          toast({ title: 'Action failed', description: result.error, variant: 'error' });
          return;
        }
        toast({ title: 'Responder updated', description: result.message, variant: 'success' });
        router.refresh();
      } catch (err) {
        console.error('[admin/responders] client action failed', {
          step: 'client',
          id: responderId,
          message: err instanceof Error ? err.message : String(err),
          code: errorFieldValue(err, 'code'),
          details: errorFieldValue(err, 'details'),
          hint: errorFieldValue(err, 'hint')
        });
        toast({ title: 'Action failed', description: 'Could not update responder.', variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  function submitReject() {
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      toast({ title: 'Action failed', description: 'Enter a rejection reason', variant: 'error' });
      return;
    }
    const responder = rejectTarget;
    setRejectTarget(null);
    setRejectReason('');
    runAction(responder, 'reject', reason);
  }

  function actionButtons(responder: ResponderListItem) {
    const busy = (action: ModerationAction) => pendingKey === `${responder.id}:${action}`;
    const canApprove = responder.requiredDocsUploaded >= requiredDocumentTypes.length;
    if (responder.approvalStatus === 'pending') {
      return (
        <div className="flex flex-col items-end gap-1">
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!canApprove || pendingKey !== null}
              title={
                canApprove
                  ? undefined
                  : 'Driving Licence and Identity Proof (Aadhaar or PAN) are required before approval.'
              }
              onClick={() => runAction(responder, 'approve')}
            >
              {busy('approve') ? 'Approving…' : 'Approve'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="emergency"
              onClick={() => {
                setRejectTarget(responder);
                setRejectReason('');
              }}
            >
              Reject
            </Button>
          </div>
          {!canApprove && (
            <p className="max-w-56 text-right text-xs text-navy-400">
              Upload Driving Licence and Identity Proof to approve.
            </p>
          )}
        </div>
      );
    }
    if (responder.approvalStatus === 'approved') {
      return (
        <Button type="button" size="sm" variant="outline" onClick={() => runAction(responder, 'suspend')}>
          {busy('suspend') ? 'Suspending…' : 'Suspend'}
        </Button>
      );
    }
    return (
      <Button type="button" size="sm" onClick={() => runAction(responder, 'reactivate')}>
        {busy('reactivate') ? 'Updating…' : 'Reactivate/Approve'}
      </Button>
    );
  }

  const renderTable = (tab: ResponderTab) => {
    const rows = tab === 'all' ? filtered : filtered.filter((responder) => responder.approvalStatus === tab);
    return (
      <div className="overflow-x-auto rounded-lg border border-navy-100 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Driver</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Vehicle</TableHead>
              <TableHead>Approval</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Registered</TableHead>
              <TableHead>Documents</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <span className="block font-semibold">{row.fullName}</span>
                  <span className="block text-xs text-navy-400">{row.email ?? 'Not provided'}</span>
                </TableCell>
                <TableCell className="text-sm">{row.phone ?? 'Not provided'}</TableCell>
                <TableCell>
                  <span className="block">{row.vehicleNumber}</span>
                  <span className="block text-xs text-navy-400">{row.categoryName || '—'}</span>
                </TableCell>
                <TableCell><Badge variant={approvalVariant[row.approvalStatus]}>{titleCase(row.approvalStatus)}</Badge></TableCell>
                <TableCell><Badge variant="secondary">{titleCase(row.status)}</Badge></TableCell>
                <TableCell className="text-xs text-navy-400">{new Date(row.registeredAt).toLocaleDateString()}</TableCell>
                <TableCell><Badge variant="secondary">Docs {row.requiredDocsUploaded}/2</Badge></TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    {actionButtons(row)}
                    <Link
                      href={`/admin/responders/${row.id}`}
                      className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
                      aria-label={`View details for ${row.fullName}`}
                    >
                      View details
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-navy-400">{tab === 'all' ? 'No responders found.' : `No ${tab} responders found.`}</p>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Responders" description="Review applications, approve drivers, and manage responder access." />
      {error ? (
        <ErrorState title="Could not load responders" description={error} />
      ) : (
        <>
          <div className="relative max-w-md rounded-lg border border-navy-100 bg-white p-4">
            <Search className="pointer-events-none absolute left-7 top-7 h-4 w-4 text-navy-400" />
            <Input className="pl-9" placeholder="Search name, email, phone, vehicle or category" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Tabs value={activeTab} onValueChange={onTabChange}>
            <TabsList>
              {tabs.map((tab) => (
                <TabsTrigger key={tab} value={tab}>{tab === 'all' ? 'All' : titleCase(tab)} ({counts[tab]})</TabsTrigger>
              ))}
            </TabsList>
            {tabs.map((tab) => (
              <TabsContent key={tab} value={tab}>{renderTable(tab)}</TabsContent>
            ))}
          </Tabs>
        </>
      )}

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => { if (!open) { setRejectTarget(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject responder</DialogTitle>
            <DialogDescription>Provide a reason. This will be visible in the responder review record.</DialogDescription>
          </DialogHeader>
          <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Reason for rejection" rows={4} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setRejectTarget(null); setRejectReason(''); }}>Cancel</Button>
            <Button type="button" variant="emergency" onClick={submitReject}>
              {pendingKey ? 'Saving…' : 'Confirm reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
