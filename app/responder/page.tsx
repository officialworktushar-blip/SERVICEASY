import { startOfDay } from 'date-fns';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DriverDashboard } from '@/components/responder/driver-dashboard';
import { getCurrentDriverAmbulance, logAuthRedirect } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Driver home' };

export const dynamic = 'force-dynamic';

export default async function ResponderHomePage() {
  const driver = await getCurrentDriverAmbulance();
  if (!driver) {
    logAuthRedirect('driver_home_missing', { path: '/responder' });
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>No ambulance assigned</CardTitle>
            <CardDescription>
              Ask your vendor to assign an ambulance to your driver account. Once an ambulance is
              linked to your login it will appear here.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-navy-400">
              If you believe this is a mistake, contact your vendor or{' '}
              <Link href="/" className="font-semibold text-emergency hover:underline">
                SERVICEASY support
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { context, ambulance } = driver;
  const supabase = createClient();

  const { data: category } = await supabase
    .from('ambulance_categories')
    .select('name')
    .eq('id', ambulance.category_id)
    .maybeSingle();

  const todayStart = startOfDay(new Date()).toISOString();
  const { data: todayRows } = await supabase
    .from('bookings')
    .select('id, status, estimated_fare')
    .eq('assigned_ambulance_id', ambulance.id)
    .gte('created_at', todayStart);

  const completedToday = (todayRows ?? []).filter((row) => row.status === 'completed');
  const todayEarnings = completedToday.reduce(
    (sum, row) => sum + Number(row.estimated_fare || 0),
    0
  );

  const { data: activeRows } = await supabase
    .from('bookings')
    .select('id, status, customer_name, pickup_address, destination_text, estimated_fare')
    .eq('assigned_ambulance_id', ambulance.id)
    .in('status', ['accepted', 'on_the_way', 'arrived', 'picked_up'])
    .order('created_at', { ascending: false })
    .limit(1);

  const activeRow = activeRows?.[0];

  return (
    <DriverDashboard
      ambulanceId={ambulance.id}
      vehicleNumber={ambulance.vehicle_number}
      model={ambulance.model}
      availability={ambulance.availability}
      isActive={ambulance.is_active}
      verificationStatus={ambulance.verification_status}
      categoryName={category?.name ?? null}
      userLabel={context.profile.full_name || 'Driver'}
      todayTrips={completedToday.length}
      todayEarnings={todayEarnings}
      activeTrip={
        activeRow
          ? {
              id: activeRow.id,
              status: activeRow.status,
              customerName: activeRow.customer_name,
              pickupAddress: activeRow.pickup_address,
              destinationText: activeRow.destination_text,
              estimatedFare: Number(activeRow.estimated_fare || 0)
            }
          : null
      }
    />
  );
}
