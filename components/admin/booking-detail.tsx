'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { ArrowLeft, Clock3, ExternalLink, MapPin, Navigation, Phone } from 'lucide-react';
import { BookingAssign, type AssignableVendor } from '@/components/admin/booking-assign';
import { BookingOperations, type BookingRequestRow } from '@/components/admin/booking-operations';
import { MapView, type MapMarker, type MapPolyline } from '@/src/components/map/map-view';
import type { LatLng } from '@/src/lib/maps/types';
import { StatusBadge } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { createClient } from '@/lib/supabase/client';
import type { BookingStatus, PaymentStatus } from '@/lib/supabase/types';
import { cn, formatCurrency, formatDateTime, titleCase } from '@/lib/utils';

type LiveLocation = {
  ambulance_id: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  updated_at: string;
};

export type BookingDetailData = {
  booking: {
    id: string;
    tracking_token: string;
    customer_name: string;
    customer_phone: string;
    pickup_address: string;
    pickup_lat: number;
    pickup_lng: number;
    destination_text: string | null;
    destination_lat: number | null;
    destination_lng: number | null;
    distance_km: number;
    estimated_fare: number;
    booking_fee: number;
    status: BookingStatus;
    assigned_vendor_id: string | null;
    assigned_ambulance_id: string | null;
    refund_flagged: boolean;
    cancellation_reason: string | null;
    search_started_at: string | null;
    created_at: string;
    accepted_at: string | null;
    on_the_way_at: string | null;
    arrived_at: string | null;
    picked_up_at: string | null;
    completed_at: string | null;
    cancelled_at: string | null;
  };
  categoryName: string;
  hospitalName: string | null;
  assignedVendorName: string | null;
  assignable: AssignableVendor[];
  ambulance: {
    id: string;
    vehicleNumber: string;
    model: string | null;
    driverName: string | null;
    driverPhone: string | null;
    vendorName: string | null;
    availability: string;
  } | null;
  location: LiveLocation | null;
  payment: {
    id: string;
    status: PaymentStatus;
    amount: number;
    razorpay_payment_id: string | null;
    created_at: string;
  } | null;
  refund: { amount: number; status: string; created_at: string } | null;
  refunds: { id: string; amount: number; status: string; reason: string; created_at: string }[];
  requests: BookingRequestRow[];
};

const locationSchema = z.object({
  ambulance_id: z.string().uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().nullable().optional(),
  speed: z.number().nullable().optional(),
  updated_at: z.string()
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata'
});

function formatDate(value: string | null) {
  return value ? dateFormatter.format(new Date(value)) : 'Pending';
}

export function AdminBookingDetail({ data, serverNow }: { data: BookingDetailData; serverNow: number }) {
  const [location, setLocation] = useState(data.location);
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    setLocation(data.location);
  }, [data.location]);

  const bookingId = data.booking.id;
  const ambulanceId = data.ambulance?.id ?? null;
  const ambulanceLabel = data.ambulance
    ? `${data.ambulance.vehicleNumber}${data.ambulance.model ? ` (${data.ambulance.model})` : ''}`
    : null;
  const pickupLat = data.booking.pickup_lat;
  const pickupLng = data.booking.pickup_lng;
  const destinationLat = data.booking.destination_lat ?? null;
  const destinationLng = data.booking.destination_lng ?? null;
  const pickupAddress = data.booking.pickup_address;
  const destinationText = data.booking.destination_text;
  const hospitalName = data.hospitalName;

  useEffect(() => {
    if (!ambulanceId) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`admin-booking-location-${bookingId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ambulance_locations',
          filter: `ambulance_id=eq.${ambulanceId}`
        },
        (payload) => {
          const parsed = locationSchema.safeParse(payload.new);
          if (!parsed.success) return;
          setLocation({
            ambulance_id: parsed.data.ambulance_id,
            lat: parsed.data.lat,
            lng: parsed.data.lng,
            heading: parsed.data.heading ?? null,
            speed: parsed.data.speed ?? null,
            updated_at: parsed.data.updated_at
          });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [ambulanceId, bookingId]);

  const pickup = useMemo<LatLng>(() => ({ lat: pickupLat, lng: pickupLng }), [pickupLat, pickupLng]);
  const destination = useMemo<LatLng | null>(
    () =>
      destinationLat !== null &&
      destinationLng !== null &&
      Number.isFinite(destinationLat) &&
      Number.isFinite(destinationLng)
        ? { lat: destinationLat, lng: destinationLng }
        : null,
    [destinationLat, destinationLng]
  );
  const locationLat = location?.lat ?? null;
  const locationLng = location?.lng ?? null;
  const locationHeading = location?.heading ?? null;
  const ambulance = useMemo<LatLng | null>(
    () => (locationLat !== null && locationLng !== null ? { lat: locationLat, lng: locationLng } : null),
    [locationLat, locationLng]
  );
  const stale = location ? now - Date.parse(location.updated_at) > 30000 : true;
  const fitTo = useMemo<LatLng[]>(
    () => [pickup, ...(destination ? [destination] : []), ...(ambulance ? [ambulance] : [])],
    [ambulance, destination, pickup]
  );

  const markers = useMemo<MapMarker[]>(() => {
    const values: MapMarker[] = [
      {
        id: 'pickup',
        position: pickup,
        label: 'Pickup',
        detail: pickupAddress,
        variant: 'pickup'
      }
    ];

    if (destination) {
      values.push({
        id: 'destination',
        position: destination,
        label: 'Destination',
        detail: hospitalName || destinationText || 'Hospital',
        variant: 'hospital'
      });
    }

    if (ambulance && ambulanceId) {
      values.push({
        id: 'ambulance',
        position: ambulance,
        label: ambulanceLabel || 'Ambulance',
        detail: `${ambulanceLabel || 'Vehicle'} · ${stale ? 'Stale' : 'Live'}`,
        variant: stale ? 'offline' : 'busy',
        heading: locationHeading
      });
    }

    return values;
  }, [ambulance, ambulanceId, ambulanceLabel, destination, hospitalName, locationHeading, pickup, pickupAddress, destinationText, stale]);

  const polylines = useMemo<MapPolyline[]>(() => {
    const points: LatLng[] = [];
    if (ambulance) points.push(ambulance);
    points.push(pickup);
    if (destination) points.push(destination);
    return [{ id: 'route', points, color: '#d7263d' }];
  }, [ambulance, destination, pickup]);

  const timeline = [
    { label: 'Created', value: data.booking.created_at },
    { label: 'Accepted', value: data.booking.accepted_at },
    { label: 'On the way', value: data.booking.on_the_way_at },
    { label: 'Arrived', value: data.booking.arrived_at },
    { label: 'Picked up', value: data.booking.picked_up_at },
    { label: 'Completed', value: data.booking.completed_at },
    { label: 'Cancelled', value: data.booking.cancelled_at }
  ];

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin/bookings">
          <ArrowLeft className="h-4 w-4" />
          All bookings
        </Link>
      </Button>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold sm:text-3xl">Booking {data.booking.tracking_token.slice(0, 8)}</h1>
            <StatusBadge status={data.booking.status} />
            {data.refund && <Badge variant="warning">Refund {data.refund.status}</Badge>}
          </div>
          <p className="mt-1 text-sm text-navy-400">
            {data.categoryName} · {formatDate(data.booking.created_at)}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/track/${data.booking.tracking_token}`} target="_blank">
            <ExternalLink className="h-4 w-4" />
            Open customer view
          </Link>
        </Button>
      </div>

      <BookingOperations
        bookingId={data.booking.id}
        status={data.booking.status}
        payment={
          data.payment?.razorpay_payment_id
            ? {
                razorpayPaymentId: data.payment.razorpay_payment_id,
                amount: data.payment.amount,
                refunded: data.refunds.reduce(
                  (sum, refund) => sum + (refund.status === 'failed' ? 0 : refund.amount),
                  0
                )
              }
            : null
        }
      />

      {data.assignable.length > 0 && (
        <BookingAssign
          bookingId={data.booking.id}
          isReassign={data.booking.assigned_vendor_id !== null}
          vendors={data.assignable}
        />
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Live map</CardTitle>
          <CardDescription>
            Pickup, destination and the assigned ambulance location.
            {location && ` Last update ${formatDate(location.updated_at)}.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[420px] overflow-hidden rounded-lg border border-navy-100">
            <MapView
              center={ambulance || pickup}
              markers={markers}
              polylines={polylines}
              fitTo={fitTo}
              className="h-full rounded-none border-0"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Booking</CardTitle>
            <CardDescription>Customer and trip details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Customer</span>
              <span className="text-right font-semibold">{data.booking.customer_name}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Phone</span>
              <a className="flex items-center gap-1 font-semibold" href={`tel:${data.booking.customer_phone.replace(/[^\d+]/g, '')}`}>
                <Phone className="h-3.5 w-3.5" />
                {data.booking.customer_phone}
              </a>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Pickup</span>
              <span className="max-w-[60%] text-right font-semibold">{data.booking.pickup_address}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Destination</span>
              <span className="max-w-[60%] text-right font-semibold">
                {data.hospitalName || data.booking.destination_text || 'Not set'}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Distance</span>
              <span className="font-semibold">{data.booking.distance_km} km</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Trip estimate</span>
              <span className="font-semibold">{formatCurrency(data.booking.estimated_fare)}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Booking fee</span>
              <span className="font-semibold">{formatCurrency(data.booking.booking_fee)}</span>
            </div>
            {data.booking.cancellation_reason && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Cancellation reason</span>
                <span className="max-w-[60%] text-right font-semibold">{data.booking.cancellation_reason}</span>
              </div>
            )}
            {data.booking.refund_flagged && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Refund flag</span>
                <Badge variant="emergency">Needs review</Badge>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ambulance and payment</CardTitle>
            <CardDescription>Assignment and money status.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Vendor</span>
              <span className="text-right font-semibold">
                {data.assignedVendorName || data.ambulance?.vendorName || 'Not assigned'}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Ambulance</span>
              <span className="font-semibold">{data.ambulance?.vehicleNumber || '—'}</span>
            </div>
            {data.ambulance?.model && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Model</span>
                <span className="font-semibold">{data.ambulance.model}</span>
              </div>
            )}
            {data.ambulance?.driverName && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Driver</span>
                <span className="font-semibold">{data.ambulance.driverName}</span>
              </div>
            )}
            {data.ambulance?.driverPhone && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Driver phone</span>
                <a className="flex items-center gap-1 font-semibold" href={`tel:${data.ambulance.driverPhone.replace(/[^\d+]/g, '')}`}>
                  <Phone className="h-3.5 w-3.5" />
                  {data.ambulance.driverPhone}
                </a>
              </div>
            )}
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Location</span>
              <span className={cn('text-right font-semibold', stale && 'text-emergency')}>
                {location ? (stale ? 'Stale' : 'Live') : 'No location'}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-navy-400">Payment</span>
              <span className="font-semibold">{data.payment?.status || 'Not recorded'}</span>
            </div>
            {data.payment && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Paid</span>
                <span className="font-semibold">{formatCurrency(data.payment.amount)}</span>
              </div>
            )}
            {data.refund && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-navy-400">Latest refund</span>
                <span className="font-semibold">{formatCurrency(data.refund.amount)}</span>
              </div>
            )}
            {data.refunds.map((refund) => (
              <div key={refund.id} className="flex items-start justify-between gap-4">
                <span className="text-navy-400">{titleCase(refund.status)} refund</span>
                <span className="max-w-[60%] text-right font-semibold">
                  {formatCurrency(refund.amount)} · {formatDateTime(refund.created_at)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dispatch attempts</CardTitle>
          <CardDescription>Vendors offered this booking and how they answered.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.requests.length === 0 ? (
            <p className="text-sm text-navy-400">No dispatch requests were sent.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Ambulance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Distance</TableHead>
                  <TableHead>Sent</TableHead>
                  <TableHead>Responded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.requests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell className="font-semibold">{request.vendorName || 'Unknown vendor'}</TableCell>
                    <TableCell className="text-xs text-navy-400">{request.ambulanceLabel || '—'}</TableCell>
                    <TableCell><Badge variant="secondary">{titleCase(request.status)}</Badge></TableCell>
                    <TableCell>{request.distanceKm} km</TableCell>
                    <TableCell className="text-xs text-navy-400">{formatDateTime(request.sentAt)}</TableCell>
                    <TableCell className="text-xs text-navy-400">{formatDateTime(request.respondedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status timeline</CardTitle>
          <CardDescription>Milestones recorded for this booking.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {timeline.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-4 border-b border-navy-50 pb-2 text-sm last:border-0">
                <span className={cn('flex items-center gap-2 font-medium', !item.value && 'text-navy-400')}>
                  {item.value ? (
                    <Navigation className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Clock3 className="h-4 w-4 text-navy-300" />
                  )}
                  {item.label}
                </span>
                <span className="text-xs text-navy-400">{formatDate(item.value)}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-xs text-navy-400">
        <MapPin className="h-3.5 w-3.5" />
        Tracking token: <span className="font-mono">{data.booking.tracking_token}</span>
      </div>
    </div>
  );
}
