'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import {
  approveVendorAction,
  reactivateVendorAction,
  rejectVendorAction,
  suspendVendorAction,
  type VendorActionResult
} from '@/app/admin/vendors/actions';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { approvalStatusValues } from '@/lib/enums';
import { errorFieldValue } from '@/lib/error-fields';
import type { ApprovalStatus } from '@/lib/supabase/types';
import { cn, titleCase } from '@/lib/utils';

export type VendorListItem = {
  id: string;
  businessName: string;
  ownerName: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  ambulanceCount: number;
  approvalStatus: ApprovalStatus;
  docsComplete: boolean;
  documentsUploaded: number;
  registeredAt: string;
};

type VendorTab = 'all' | ApprovalStatus;
type ModerationAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

const tabs: VendorTab[] = ['all', ...approvalStatusValues];

const approvalVariant: Record<ApprovalStatus, 'warning' | 'success' | 'secondary' | 'emergency'> = {
  pending: 'warning',
  approved: 'success',
  suspended: 'secondary',
  rejected: 'emergency'
};

function isTab(value: string): value is VendorTab {
  return tabs.some((tab) => tab === value);
}

export function VendorsManager({
  vendors,
  error,
  warning,
  initialStatus = 'all'
}: {
  vendors: VendorListItem[];
  error?: string | null;
  warning?: string | null;
  initialStatus?: VendorTab;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<VendorTab>(initialStatus);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<VendorListItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const result: Record<VendorTab, number> = {
      all: vendors.length,
      pending: 0,
      approved: 0,
      suspended: 0,
      rejected: 0
    };
    vendors.forEach((vendor) => {
      result[vendor.approvalStatus] += 1;
    });
    return result;
  }, [vendors]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return vendors;
    return vendors.filter((vendor) =>
      [
        vendor.businessName,
        vendor.ownerName,
        vendor.email ?? '',
        vendor.phone ?? '',
        vendor.city ?? ''
      ].some((value) => value.toLowerCase().includes(query))
    );
  }, [vendors, search]);

  function onTabChange(value: string) {
    if (!isTab(value)) return;
    setActiveTab(value);
    const params = new URLSearchParams(window.location.search);
    if (value === 'all') params.delete('status');
    else params.set('status', value);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function runAction(vendor: VendorListItem, action: ModerationAction, reason?: string) {
    const vendorId = vendor.id;
    const key = `${vendorId}:${action}`;
    setPendingKey(key);

    startTransition(async () => {
      try {
        let result: VendorActionResult;
        if (action === 'approve') result = await approveVendorAction(vendorId);
        else if (action === 'reject') result = await rejectVendorAction(vendorId, reason ?? '');
        else if (action === 'suspend') result = await suspendVendorAction(vendorId);
        else result = await reactivateVendorAction(vendorId);

        if (!result.ok) {
          toast({ title: 'Action failed', description: result.error, variant: 'error' });
          return;
        }
        toast({ title: 'Vendor updated', description: result.message, variant: 'success' });
        router.refresh();
      } catch (err) {
        console.error('[admin/vendors] client action failed', {
          step: 'client',
          id: vendorId,
          message: err instanceof Error ? err.message : String(err),
          code: errorFieldValue(err, 'code'),
          details: errorFieldValue(err, 'details'),
          hint: errorFieldValue(err, 'hint')
        });
        toast({ title: 'Action failed', description: 'Could not update vendor.', variant: 'error' });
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
    const vendor = rejectTarget;
    setRejectTarget(null);
    setRejectReason('');
    runAction(vendor, 'reject', reason);
  }

  function actionButtons(vendor: VendorListItem) {
    const busy = (action: ModerationAction) => pendingKey === `${vendor.id}:${action}`;
    if (vendor.approvalStatus === 'pending') {
      return (
        <div className="flex flex-col items-end gap-1">
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!vendor.docsComplete || pendingKey !== null}
              title={
                vendor.docsComplete
                  ? undefined
                  : 'Identity Proof (Aadhaar or PAN) must be uploaded before approval.'
              }
              onClick={() => runAction(vendor, 'approve')}
            >
              {busy('approve') ? 'Approving…' : 'Approve'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="emergency"
              onClick={() => {
                setRejectTarget(vendor);
                setRejectReason('');
              }}
            >
              Reject
            </Button>
          </div>
          {!vendor.docsComplete && (
            <p className="max-w-56 text-right text-xs text-navy-400">
              Identity Proof upload required to approve.
            </p>
          )}
        </div>
      );
    }
    if (vendor.approvalStatus === 'approved') {
      return (
        <Button type="button" size="sm" variant="outline" onClick={() => runAction(vendor, 'suspend')}>
          {busy('suspend') ? 'Suspending…' : 'Suspend'}
        </Button>
      );
    }
    return (
      <Button type="button" size="sm" onClick={() => runAction(vendor, 'reactivate')}>
        {busy('reactivate') ? 'Updating…' : 'Reactivate/Approve'}
      </Button>
    );
  }

  const renderTable = (tab: VendorTab) => {
    const rows = tab === 'all' ? filtered : filtered.filter((vendor) => vendor.approvalStatus === tab);
    return (
      <div className="overflow-x-auto rounded-lg border border-navy-100 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Business</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>City</TableHead>
              <TableHead>Ambulances</TableHead>
              <TableHead>Docs</TableHead>
              <TableHead>Approval</TableHead>
              <TableHead>Registered</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <span className="block font-semibold">{row.businessName}</span>
                </TableCell>
                <TableCell className="text-sm">{row.ownerName}</TableCell>
                <TableCell>
                  <span className="block text-sm">{row.phone ?? 'Not provided'}</span>
                  <span className="block text-xs text-navy-400">{row.email ?? 'Not provided'}</span>
                </TableCell>
                <TableCell className="text-sm">{row.city ?? '—'}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{row.ambulanceCount}</Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={row.docsComplete ? 'success' : 'warning'}>
                    {row.docsComplete ? 'Complete' : 'Incomplete'}
                  </Badge>
                  {row.documentsUploaded > 0 && (
                    <span className="ml-1 text-xs text-navy-400">({row.documentsUploaded}/3)</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={approvalVariant[row.approvalStatus]}>
                    {titleCase(row.approvalStatus)}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-navy-400">
                  {new Date(row.registeredAt).toLocaleDateString()}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    {actionButtons(row)}
                    <Link
                      href={`/admin/vendors/${row.id}`}
                      className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
                      aria-label={`View details for ${row.businessName}`}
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
          <p className="p-8 text-center text-sm text-navy-400">
            {tab === 'all' ? 'No vendors found.' : `No ${tab} vendors found.`}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendors"
        description="Review ambulance vendor applications, verify documents, and manage vendor access."
        action={
          <Button asChild variant="emergency">
            <Link href="/admin/vendors/new">
              <Plus className="h-4 w-4" /> Add Vendor
            </Link>
          </Button>
        }
      />
      {warning && !error && (
        <Alert variant="emergency">
          <AlertDescription>{warning}</AlertDescription>
        </Alert>
      )}
      {error ? (
        <ErrorState title="Could not load vendors" description={error} />
      ) : (
        <>
          <div className="relative max-w-md rounded-lg border border-navy-100 bg-white p-4">
            <Search className="pointer-events-none absolute left-7 top-7 h-4 w-4 text-navy-400" />
            <Input
              className="pl-9"
              placeholder="Search business, owner, email, phone or city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Tabs value={activeTab} onValueChange={onTabChange}>
            <TabsList>
              {tabs.map((tab) => (
                <TabsTrigger key={tab} value={tab}>
                  {tab === 'all' ? 'All' : titleCase(tab)} ({counts[tab]})
                </TabsTrigger>
              ))}
            </TabsList>
            {tabs.map((tab) => (
              <TabsContent key={tab} value={tab}>
                {renderTable(tab)}
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}

      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject vendor</DialogTitle>
            <DialogDescription>
              Provide a reason. This will be visible in the vendor review record.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason for rejection"
            rows={4}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason('');
              }}
            >
              Cancel
            </Button>
            <Button type="button" variant="emergency" onClick={submitReject}>
              {pendingKey ? 'Saving…' : 'Confirm reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
