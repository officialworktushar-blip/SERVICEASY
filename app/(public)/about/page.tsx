import Link from 'next/link';
import { ArrowRight, Clock3, HeartHandshake, MapPinned, Phone, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { publicEnv } from '@/lib/env';

export const metadata = {
  title: 'About us',
  description:
    'Learn why SERVICEASY exists, how our 24/7 ambulance dispatch works, and the values that guide every booking.'
};

const values: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Clock3,
    title: 'Speed with care',
    description:
      'Requests reach nearby verified ambulance partners immediately. We never trade a faster click for a safer handover.'
  },
  {
    icon: ShieldCheck,
    title: 'Transparency first',
    description:
      'The fare, booking fee and refund rules are shown before payment. No hidden charges after the patient is picked up.'
  },
  {
    icon: Users,
    title: 'Verified partners',
    description:
      'Every vendor, ambulance and crew is reviewed by our operations team before they accept a booking from the public.'
  },
  {
    icon: HeartHandshake,
    title: 'Human support',
    description:
      'A real person answers our support line around the clock. Technology helps us move faster, never replaces that call.'
  }
];

const stats = [
  { value: '24/7', label: 'Dispatch and support' },
  { value: '4', label: 'Steps from request to pickup' },
  { value: 'Live', label: 'Token-scoped tracking' },
  { value: 'INR', label: 'Transparent local pricing' }
];

export default function AboutPage() {
  return (
    <>
      <section className="bg-gradient-to-br from-navy-900 via-navy to-navy-800 py-16 text-white">
        <div className="container max-w-3xl">
          <Badge variant="emergency" className="mb-5 gap-1.5 px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Ambulance Support – Fast • Reliable • Always There
          </Badge>
          <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">
            Built for the moments that cannot wait
          </h1>
          <p className="mt-5 text-base text-navy-100 sm:text-lg">
            SERVICEASY started with a simple problem: finding the right ambulance at the right time is confusing,
            slow and often opaque. We built a booking flow that shows the fare upfront, dispatches the nearest
            available verified ambulance partner, and keeps the family informed until the patient reaches care.
          </p>
        </div>
      </section>

      <section className="container py-14">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Our mission</h2>
            <p className="mt-4 text-sm leading-relaxed text-navy-600">
              To make dependable ambulance transport reachable from any phone, at any hour, without a call list of
              unknown operators. A patient or family member should be able to pin a location, choose the level of
              care, and see a clear price in minutes.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-navy-600">
              We focus on the unglamorous parts of emergency transport: accurate pickup pins, honest quotes,
              audited payments, disciplined dispatch, and status updates that families can trust. When the road is
              stressful, the booking should not be.
            </p>
            <h3 className="mt-8 text-lg font-bold">Always on, every day</h3>
            <p className="mt-2 text-sm leading-relaxed text-navy-600">
              Emergencies do not follow office hours. Support, dispatch and refunds operate 24/7, with a direct phone
              line for anyone who cannot complete an online booking.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="emergency">
                <Link href="/book">
                  Book Ambulance <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <a href={`tel:${publicEnv.supportPhone}`}>
                  <Phone className="h-4 w-4 text-emergency" /> {publicEnv.supportPhone}
                </a>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {stats.map((stat) => (
              <Card key={stat.label} className="bg-surface/60">
                <CardHeader className="pb-1">
                  <CardTitle className="text-2xl text-emergency">{stat.value}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{stat.label}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-navy-100 bg-surface/50 py-14">
        <div className="container">
          <h2 className="text-2xl font-bold sm:text-3xl">What we stand for</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {values.map((value) => (
              <Card key={value.title}>
                <CardHeader className="flex flex-row items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emergency-50 text-emergency">
                    <value.icon className="h-5 w-5" />
                  </span>
                  <CardTitle className="pt-2">{value.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed">{value.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-10 rounded-xl border border-navy-100 bg-white p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <MapPinned className="h-5 w-5 text-emergency" /> Built around your location
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-navy-600">
              Pickup accuracy changes everything in an emergency. That is why the flow asks for a precise pin,
              shows nearby hospitals by distance, and keeps the tracking link tied to a private token instead of
              exposing personal details.
            </p>
            <Button asChild variant="link" className="mt-3 px-0">
              <Link href="/how-it-works">See the full booking flow <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
