import { startOfDay, subDays } from 'date-fns';
import { notFound } from 'next/navigation';
import { BadgeCheck, Wallet } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/shared/state';
import { Card, CardContent } from '@/components/ui/card';
import { requireResponder } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { formatCurrency, formatDateTime } from '@/lib/utils';

export const metadata = { title: 'Earnings' };

export const dynamic = 'force-dynamic';

export default async function ResponderEarningsPage() {
  const context = await requireResponder();
  if (!context.responder) notFound();

  const supabase = createClient();
  const { data: trips, error } = await supabase
    .from('bookings')
    .select('id, customer_name, estimated_fare, completed_at')
    .eq('assigned_responder_id', context.responder.id)
    .eq('status', 'completed')
    .order('completed_at', { ascending: false });

  if (error) notFound();

  const completed = trips ?? [];
  const todayStart = startOfDay(new Date()).getTime();
  const weekStart = startOfDay(subDays(new Date(), 6)).getTime();

  const sumSince = (since: number) =>
    completed.reduce((total, trip) => {
      const time = trip.completed_at ? Date.parse(trip.completed_at) : Number.NaN;
      return Number.isFinite(time) && time >= since
        ? total + Number(trip.estimated_fare || 0)
        : total;
    }, 0);

  const summary = [
    { label: 'Today', value: sumSince(todayStart), icon: Wallet },
    { label: 'Last 7 days', value: sumSince(weekStart), icon: BadgeCheck },
    {
      label: 'All time',
      value: completed.reduce((total, trip) => total + Number(trip.estimated_fare || 0), 0),
      icon: Wallet
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Earnings" description="Completed trip earnings based on estimated fares." />

      <div className="grid gap-4 sm:grid-cols-3">
        {summary.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardContent className="space-y-2 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-navy-400">{item.label}</p>
                  <Icon className="h-5 w-5 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold">{formatCurrency(item.value)}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardContent className="p-5">
          <h2 className="text-lg font-bold">Recent trips</h2>
          <div className="mt-4">
            {completed.length === 0 ? (
              <EmptyState
                title="No completed trips yet"
                description="Your earnings will appear after you complete a trip."
              />
            ) : (
              <div className="divide-y divide-navy-100">
                {completed.map((trip) => (
                  <div
                    key={trip.id}
                    className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-semibold">{trip.customer_name}</p>
                      <p className="text-xs text-navy-400">{formatDateTime(trip.completed_at)}</p>
                    </div>
                    <p className="font-bold">{formatCurrency(trip.estimated_fare)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
