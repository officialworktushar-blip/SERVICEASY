'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, SlidersHorizontal } from 'lucide-react';
import { EmptyState, PageHeader, StatusBadge } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils';

export type AdminBookingRow = {
  id: string;
  trackingToken: string;
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  categoryName: string;
  vendorName: string | null;
  status: string;
  estimate: number;
  createdAt: string;
  refundFlagged: boolean;
};

const statuses = [
  'pending_payment',
  'searching',
  'accepted',
  'on_the_way',
  'arrived',
  'picked_up',
  'completed',
  'cancelled',
  'no_ambulance_found'
];

export function BookingsManager({
  bookings,
  categories
}: {
  bookings: AdminBookingRow[];
  categories: { id: string; name: string }[];
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      if (status && booking.status !== status) return false;
      if (category && booking.categoryName !== category) return false;
      if (from && booking.createdAt.slice(0, 10) < from) return false;
      if (to && booking.createdAt.slice(0, 10) > to) return false;
      if (!needle) return true;
      return [booking.customerName, booking.customerPhone, booking.trackingToken, booking.id, booking.pickupAddress]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [bookings, category, from, search, status, to]);

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setCategory('');
    setFrom('');
    setTo('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        description="Filter every ambulance request and open its dispatch detail."
        action={<Badge variant="secondary">{filtered.length} of {bookings.length}</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>Search by customer, phone, tracking token or booking ID.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="absolute left-3 top-3 h-4 w-4 text-navy-400" />
            <Input
              className="pl-9"
              placeholder="Search bookings"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            aria-label="Status"
            className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((item) => (
              <option key={item} value={item}>{titleCase(item)}</option>
            ))}
          </select>
          <select
            aria-label="Category"
            className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.name}>{item.name}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <Input type="date" aria-label="From date" value={from} onChange={(event) => setFrom(event.target.value)} />
            <Input type="date" aria-label="To date" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <Button type="button" variant="ghost" onClick={clearFilters} className="sm:col-span-2 lg:col-span-5 justify-self-start">
            <SlidersHorizontal className="h-4 w-4" />
            Clear filters
          </Button>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>All bookings</CardTitle>
          <CardDescription>Open a booking to manage assignment, cancellation and refunds.</CardDescription>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState title="No matching bookings" description="Adjust the filters or clear them to see all requests." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Pickup</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Estimate</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <Link className="font-semibold hover:underline" href={`/admin/bookings/${booking.id}`}>
                        {booking.customerName}
                      </Link>
                      <p className="text-xs text-navy-400">{booking.customerPhone}</p>
                      <p className="font-mono text-xs text-navy-400">{booking.trackingToken.slice(0, 8)}</p>
                    </TableCell>
                    <TableCell>{booking.categoryName}</TableCell>
                    <TableCell className="text-sm">{booking.vendorName || '—'}</TableCell>
                    <TableCell className="max-w-xs truncate">{booking.pickupAddress}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <StatusBadge status={booking.status} />
                        {booking.refundFlagged && <Badge variant="emergency">Refund flagged</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>{formatCurrency(booking.estimate)}</TableCell>
                    <TableCell className="text-xs text-navy-400">{formatDateTime(booking.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
