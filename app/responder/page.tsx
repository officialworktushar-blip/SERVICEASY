import { startOfDay } from 'date-fns';
import { notFound } from 'next/navigation';
import { ResponderDashboard } from '@/components/responder/responder-dashboard';
import { requireResponder } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Responder home' };

export const dynamic = 'force-dynamic';

export default async function ResponderHomePage() {
  const context = await requireResponder();
  const supabase = createClient();

  const { data: responder, error: responderError } = await supabase
    .from('responders')
    .select('id, status, vehicle_number')
    .eq('profile_id', context.user.id)
    .maybeSingle();

  if (responderError || !responder) notFound();

  const todayStart = startOfDay(new Date()).toISOString();
  const { data: todayRows } = await supabase
    .from('bookings')
    .select('id, status, estimated_fare')
    .eq('assigned_responder_id', responder.id)
    .gte('created_at', todayStart);

  const completedToday = (todayRows ?? []).filter((row) => row.status === 'completed');
  const todayEarnings = completedToday.reduce(
    (sum, row) => sum + Number(row.estimated_fare || 0),
    0
  );

  const { data: activeRows } = await supabase
    .from('bookings')
    .select(
      'id, status, customer_name, pickup_address, destination_text, estimated_fare, accepted_at'
    )
    .eq('assigned_responder_id', responder.id)
    .in('status', ['accepted', 'on_the_way', 'arrived', 'picked_up'])
    .order('created_at', { ascending: false })
    .limit(1);

  const activeRow = activeRows?.[0];

  return (
    <ResponderDashboard
      responderId={responder.id}
      initialStatus={responder.status}
      vehicleNumber={responder.vehicle_number}
      userLabel={context.profile.full_name || 'Responder'}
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
              estimatedFare: Number(activeRow.estimated_fare || 0),
              acceptedAt: activeRow.accepted_at
            }
          : null
      }
    />
  );
}
