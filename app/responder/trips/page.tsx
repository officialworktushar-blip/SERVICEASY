import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, PageHeader, StatusBadge } from '@/components/shared/state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getCurrentDriverAmbulance, logAuthRedirect } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { distanceLabel, formatCurrency, formatDateTime } from '@/lib/utils';

export const metadata = { title: 'Trips' };

export const dynamic = 'force-dynamic';

export default async function ResponderTripsPage() {
  const driver = await getCurrentDriverAmbulance();
  if (!driver) {
    logAuthRedirect('driver_trips_missing', { path: '/responder/trips' });
    return (
      <div className="space-y-4">
        <PageHeader title="Trips" description="Trips assigned to your ambulance." />
        <EmptyState
          title="No ambulance assigned"
          description="Ask your vendor to assign an ambulance to your driver account."
        />
      </div>
    );
  }

  const supabase = createClient();
  const { data: trips, error } = await supabase
    .from('bookings')
    .select(
      'id, status, customer_name, pickup_address, destination_text, distance_km, estimated_fare, created_at'
    )
    .eq('assigned_ambulance_id', driver.ambulance.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[responder/trips] failed to load trips', {
      step: 'bookings.select',
      userId: driver.context.user.id,
      ambulanceId: driver.ambulance.id,
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });
    return (
      <div className="space-y-4">
        <PageHeader title="Trips" description="Trips assigned to your ambulance." />
        <Card>
          <CardHeader>
            <CardTitle>Could not load trips</CardTitle>
            <CardDescription>Please try again in a moment.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Trips" description="Trips assigned to your ambulance." />

      {!trips?.length ? (
        <EmptyState
          title="No trips yet"
          description="Trips will appear here once your ambulance is assigned to a booking."
        />
      ) : (
        <div className="space-y-3">
          {trips.map((trip) => (
            <Card key={trip.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={trip.status} />
                      <Badge variant="outline">{formatDateTime(trip.created_at)}</Badge>
                    </div>
                    <p className="text-sm font-bold">{trip.customer_name}</p>
                    <p className="text-sm text-navy-500">{trip.pickup_address}</p>
                    <p className="text-sm text-navy-400">{trip.destination_text || 'Destination on file'}</p>
                  </div>
                  <div className="flex flex-row items-center gap-3 sm:flex-col sm:items-end">
                    <p className="font-bold">{formatCurrency(trip.estimated_fare)}</p>
                    <p className="text-xs text-navy-400">{distanceLabel(trip.distance_km)}</p>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/responder/trip/${trip.id}`}>
                        View
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
