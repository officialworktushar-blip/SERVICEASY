import Link from 'next/link';
import { ArrowRight, BellRing, LineChart, MapPin, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';

const benefits = [
  {
    title: 'More bookings',
    detail: 'Reach customers across the city through one trusted ambulance marketplace.',
    icon: LineChart
  },
  {
    title: 'Manage your whole fleet',
    detail: 'Add every ambulance, driver and document in a single vendor dashboard.',
    icon: Truck
  },
  {
    title: 'Instant booking alerts',
    detail: 'New requests are pushed to your team the moment a customer books.',
    icon: BellRing
  },
  {
    title: 'Live tracking',
    detail: 'Share real-time ambulance locations with customers and dispatch.',
    icon: MapPin
  }
];

export function PartnerCta() {
  return (
    <section className="bg-surface py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-emergency">For ambulance operators</p>
          <h2 className="mt-2 text-3xl font-bold text-navy sm:text-4xl">Partner with SERVICEASY</h2>
          <p className="mt-4 text-sm text-navy-600 sm:text-base">
            Run your ambulance business on our platform. Get verified once, then grow your fleet and fill every
            vehicle with paid trips.
          </p>
        </div>
        <div className="mx-auto mt-10 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div key={benefit.title} className="rounded-xl border border-navy-100 bg-white p-5">
                <Icon className="h-6 w-6 text-emergency" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-navy">{benefit.title}</h3>
                <p className="mt-1 text-xs text-navy-400">{benefit.detail}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-10 text-center">
          <Button asChild variant="emergency" size="lg">
            <Link href="/vendor/register">
              Register as a vendor <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
