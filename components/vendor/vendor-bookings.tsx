'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ClipboardList, Inbox } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, distanceLabel, formatCurrency, formatDateTime, titleCase } from '@/lib/utils';

export type VendorBookingRow = {
  id: string;
  customerName: string;
  customerPhone: string | null;
  pickupAddress: string;
  destinationText: string | null;
  status: string;
  estimatedFare: number;
  createdAt: string;
  completedAt: string | null;
  ambulanceId: string | null;
};

export type VendorRequestRow = {
  id: string;
  status: string;
  sentAt: string;
  expiresAt: string | null;
  distanceKm: number;
  suggestedAmbulanceId: string | null;
  booking: VendorBookingRow | null;
};

type TabKey = 'requests' | 'active' | 'history';

const ACTIVE_STATUSES = new Set([
  'accepted',
  'on_the_way',
  'arrived',
  'picked_up'
]);

const HISTORY_STATUSES = new Set(['completed', 'cancelled', 'no_ambulance_found']);

type StatusBadgeVariant = 'success' | 'emergency' | 'warning' | 'secondary';

function bookingStatusVariant(status: string): StatusBadgeVariant {
  if (status === 'completed') return 'success';
  if (status === 'cancelled' || status === 'no_ambulance_found') return 'emergency';
  if (ACTIVE_STATUSES.has(status)) return 'warning';
  return 'secondary';
}

function requestStatusVariant(status: string): StatusBadgeVariant {
  if (status === 'accepted') return 'success';
  if (status === 'expired' || status === 'cancelled') return 'emergency';
  if (status === 'sent') return 'warning';
  return 'secondary';
}

function BookingCard({ booking }: { booking: VendorBookingRow }) {
  return (
    <div className="rounded-md border border-navy-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{booking.customerName}</p>
          {booking.customerPhone ? (
            <p className="text-xs text-navy-400">{booking.customerPhone}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={bookingStatusVariant(booking.status)}>{titleCase(booking.status)}</Badge>
          <span className="text-sm font-semibold">{formatCurrency(booking.estimatedFare)}</span>
          <Button asChild variant="outline" size="sm">
            <Link href={`/vendor/trips/${booking.id}`}>Open trip</Link>
          </Button>
        </div>
      </div>
      <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <p>
          <span className="text-navy-400">Pickup:</span> {booking.pickupAddress}
        </p>
        <p>
          <span className="text-navy-400">Destination:</span>{' '}
          {booking.destinationText || 'Not provided'}
        </p>
        <p>
          <span className="text-navy-400">Created:</span> {formatDateTime(booking.createdAt)}
        </p>
        <p>
          <span className="text-navy-400">Completed:</span>{' '}
          {booking.completedAt ? formatDateTime(booking.completedAt) : '—'}
        </p>
      </div>
    </div>
  );
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'requests', label: 'Requests' },
  { key: 'active', label: 'Active trips' },
  { key: 'history', label: 'History' }
];

export function VendorBookings({
  bookings,
  requests
}: {
  bookings: VendorBookingRow[];
  requests: VendorRequestRow[];
}) {
  const [tab, setTab] = useState<TabKey>('requests');

  const active = useMemo(
    () => bookings.filter((booking) => ACTIVE_STATUSES.has(booking.status)),
    [bookings]
  );
  const history = useMemo(
    () => bookings.filter((booking) => HISTORY_STATUSES.has(booking.status)),
    [bookings]
  );

  const counts: Record<TabKey, number> = {
    requests: requests.length,
    active: active.length,
    history: history.length
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bookings</CardTitle>
        <CardDescription>
          Trip offers sent to your vendor account and trips assigned to your fleet.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="tablist"
          aria-label="Booking views"
          className="flex flex-wrap gap-2 border-b border-navy-100 pb-3"
        >
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                tab === item.key
                  ? 'bg-navy text-white'
                  : 'bg-surface text-navy-500 hover:bg-navy-100'
              )}
            >
              {item.label}
              <span className="ml-2 rounded-full bg-white/20 px-1.5 py-0.5 text-xs">
                {counts[item.key]}
              </span>
            </button>
          ))}
        </div>

        {tab === 'requests' ? (
          requests.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-navy-100 p-10 text-center">
              <Inbox className="h-6 w-6 text-navy-400" />
              <p className="text-sm font-medium">No trip requests yet</p>
              <p className="text-xs text-navy-400">
                When dispatch offers a booking to your fleet it will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((request) => (
                <div key={request.id} className="rounded-md border border-navy-100 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        {request.booking?.customerName ?? 'Booking request'}
                      </p>
                      <p className="text-xs text-navy-400">
                        {distanceLabel(request.distanceKm)} · sent{' '}
                        {formatDateTime(request.sentAt)}
                        {request.expiresAt
                          ? ` · expires ${formatDateTime(request.expiresAt)}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={requestStatusVariant(request.status)}>
                        {titleCase(request.status)}
                      </Badge>
                      {request.booking ? (
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/vendor/trips/${request.booking.id}`}>Open trip</Link>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {request.booking ? (
                    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      <p>
                        <span className="text-navy-400">Pickup:</span>{' '}
                        {request.booking.pickupAddress}
                      </p>
                      <p>
                        <span className="text-navy-400">Fare:</span>{' '}
                        {formatCurrency(request.booking.estimatedFare)}
                      </p>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )
        ) : null}

        {tab === 'active' ? (
          active.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-navy-100 p-10 text-center">
              <ClipboardList className="h-6 w-6 text-navy-400" />
              <p className="text-sm font-medium">No active trips</p>
              <p className="text-xs text-navy-400">
                Accepted bookings on the way will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {active.map((booking) => (
                <BookingCard key={booking.id} booking={booking} />
              ))}
            </div>
          )
        ) : null}

        {tab === 'history' ? (
          history.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-navy-100 p-10 text-center">
              <ClipboardList className="h-6 w-6 text-navy-400" />
              <p className="text-sm font-medium">No completed trips yet</p>
              <p className="text-xs text-navy-400">
                Finished and cancelled bookings will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((booking) => (
                <BookingCard key={booking.id} booking={booking} />
              ))}
            </div>
          )
        ) : null}
      </CardContent>
    </Card>
  );
}
