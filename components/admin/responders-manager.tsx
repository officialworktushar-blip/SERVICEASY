'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, Search } from 'lucide-react';
import { moderateResponderAction } from '@/app/admin/responders/actions';
import { ErrorState, PageHeader } from '@/components/shared/state';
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
import type { ApprovalStatus, ResponderStatus } from '@/lib/supabase/types';
import { titleCase } from '@/lib/utils';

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
  documentCount: number;
};

type ResponderTab = 'all' | ApprovalStatus;

const tabs: ResponderTab[] = ['all', 'pending', 'approved', 'suspended', 'rejected'];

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
    const result: Record<ResponderTab, number> = { all: responders.length, pending: 0, approved: 0, suspended: 0, rejected: 0 };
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

  function runAction(responderId: string, action: 'approve' | 'reject' | 'suspend' | 'reactivate', reason?: string) {
    const key = `${responderId}:${action}`;
    setPendingKey(key);
    const form = new FormData();
    form.set('id', responderId);
    form.set('action', action);
    if (reason) form.set('reason', reason);
    startTransition(async () => {
      try {
        const result = await moderateResponderAction(form);
        if (!result.ok) {
          toast({ title: 'Action failed', description: result.error || 'Could not update responder.', variant: 'error' });
          return;
        }
        if (result.auditWarning) {
          toast({ title: 'Updated with warning', description: result.message, variant: 'default' });
        } else {
          toast({ title: 'Responder updated', description: result.message, variant: 'success' });
        }
        router.refresh();
      } catch (err) {
        console.error('[admin/responders] action failed', err);
        toast({ title: 'Action failed', description: 'Could not update responder.', variant: 'error' });
      } finally {
        setPendingKey(null);
      }
    });
  }

  function submitReject() {
    if (!rejectTarget || rejectReason.trim().length < 3) return;
    runAction(rejectTarget.id, 'reject', rejectReason.trim());
    setRejectTarget(null);
    setRejectReason('');
  }

  function actionButtons(responder: ResponderListItem) {
    const busy = (action: string) => pendingKey === `${responder.id}:${action}`;
    const anyBusy = pendingKey?.startsWith(`${responder.id}:`) ?? false;
    if (responder.approvalStatus === 'pending') {
      return (
        <div className="flex justify-end gap-2">
          <Button size="sm" disabled={anyBusy} onClick={() => runAction(responder.id, 'approve')}>
            {busy('approve') ? 'Approving…' : 'Approve'}
          </Button>
          <Button size="sm" variant="emergency" disabled={anyBusy} onClick={() => { setRejectTarget(responder); setRejectReason(''); }}>
            Reject
          </Button>
        </div>
      );
    }
    if (responder.approvalStatus === 'approved') {
      return (
        <Button size="sm" variant="outline" disabled={anyBusy} onClick={() => runAction(responder.id, 'suspend')}>
          {busy('suspend') ? 'Suspending…' : 'Suspend'}
        </Button>
      );
    }
    return (
      <Button size="sm" disabled={anyBusy} onClick={() => runAction(responder.id, 'reactivate')}>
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
            {rows.map((responder) => (
              <TableRow key={responder.id}>
                <TableCell>
                  <span className="block font-semibold">{responder.fullName}</span>
                  <span className="block text-xs text-navy-400">{responder.email ?? 'Not provided'}</span>
                </TableCell>
                <TableCell className="text-sm">{responder.phone ?? 'Not provided'}</TableCell>
                <TableCell>
                  <span className="block">{responder.vehicleNumber}</span>
                  <span className="block text-xs text-navy-400">{responder.categoryName || '—'}</span>
                </TableCell>
                <TableCell><Badge variant={approvalVariant[responder.approvalStatus]}>{titleCase(responder.approvalStatus)}</Badge></TableCell>
                <TableCell><Badge variant="secondary">{titleCase(responder.status)}</Badge></TableCell>
                <TableCell className="text-xs text-navy-400">{new Date(responder.registeredAt).toLocaleDateString()}</TableCell>
                <TableCell><Badge variant={responder.documentCount > 0 ? 'default' : 'secondary'}>{responder.documentCount}/4</Badge></TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    {actionButtons(responder)}
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/admin/responders/${responder.id}`} aria-label={`View details for ${responder.fullName}`}>
                        <Eye className="h-4 w-4" /> View details
                      </Link>
                    </Button>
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
            <Button type="button" variant="emergency" disabled={rejectReason.trim().length < 3 || Boolean(pendingKey)} onClick={submitReject}>
              {pendingKey ? 'Saving…' : 'Confirm reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
