'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Eye, Search } from 'lucide-react';
import { ErrorState, PageHeader, StatusBadge } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

export function RespondersManager({
  responders,
  error
}: {
  responders: ResponderListItem[];
  error?: string | null;
}) {
  const [search, setSearch] = useState('');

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
      [
        responder.fullName,
        responder.email ?? '',
        responder.phone ?? '',
        responder.vehicleNumber,
        responder.categoryName ?? ''
      ].some((value) => value.toLowerCase().includes(query))
    );
  }, [responders, search]);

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
              <TableHead>Category</TableHead>
              <TableHead>Approval</TableHead>
              <TableHead>Current status</TableHead>
              <TableHead>Registered</TableHead>
              <TableHead>Last seen</TableHead>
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
                <TableCell>{responder.vehicleNumber}</TableCell>
                <TableCell>{responder.categoryName || '—'}</TableCell>
                <TableCell>
                  <Badge variant={approvalVariant[responder.approvalStatus]}>
                    {titleCase(responder.approvalStatus)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <StatusBadge status={responder.status} />
                </TableCell>
                <TableCell className="text-xs text-navy-400">
                  {new Date(responder.registeredAt).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-xs text-navy-400">
                  {responder.lastSeenAt ? new Date(responder.lastSeenAt).toLocaleString() : 'Never'}
                </TableCell>
                <TableCell>
                  <Badge variant={responder.documentCount > 0 ? 'default' : 'secondary'}>
                    {responder.documentCount}/4
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="icon">
                    <Link href={`/admin/responders/${responder.id}`} aria-label={`View ${responder.fullName}`}>
                      <Eye className="h-4 w-4" />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length === 0 && (
          <p className="p-8 text-center text-sm text-navy-400">
            {tab === 'all' ? 'No responders found.' : `No ${tab} responders found.`}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Responders"
        description="Review applications, documents and trip history, then manage approval status."
      />

      {error ? (
        <ErrorState title="Could not load responders" description={error} />
      ) : (
        <>
          <div className="relative max-w-md rounded-lg border border-navy-100 bg-white p-4">
            <Search className="pointer-events-none absolute left-7 top-7 h-4 w-4 text-navy-400" />
            <Input
              className="pl-9"
              placeholder="Search name, email, phone, vehicle or category"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <Tabs defaultValue="all">
            <TabsList>
              {tabs.map((tab) => (
                <TabsTrigger key={tab} value={tab}>
                  {tab === 'all' ? 'All' : titleCase(tab)} ({counts[tab]})
                </TabsTrigger>
              ))}
            </TabsList>
            {tabs.map((tab) => (
              <TabsContent key={tab} value={tab}>
                <div className="mb-3 flex items-center gap-2">
                  <Badge variant={tab === 'all' ? 'default' : approvalVariant[tab]}>
                    {tab === 'all' ? 'All responders' : titleCase(tab)}
                  </Badge>
                  <span className="text-xs text-navy-400">Click the eye icon to open the full profile.</span>
                </div>
                {renderTable(tab)}
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
    </div>
  );
}
