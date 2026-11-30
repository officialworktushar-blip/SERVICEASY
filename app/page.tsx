import Link from 'next/link';
import {
  Ambulance,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  LifeBuoy,
  Phone,
  ShieldCheck,
  type LucideIcon
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { publicEnv } from '@/lib/env';

export default function HomePage() {
  return (
    <>
      <section className="bg-gradient-to-br from-navy-900 via-navy to-navy-800 py-20 text-white">
        <div className="container grid items-center gap-10 lg:grid-cols-2">
          <div>
            <Badge variant="emergency" className="mb-5 gap-1.5 px-3 py-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Available 24/7, every day
            </Badge>
            <h1 className="text-4xl font-extrabold italic leading-tight sm:text-5xl lg:text-6xl">
              Help is on the way, <span className="text-emergency">fast.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-navy-100 sm:text-lg">
              Ambulance Support – Fast • Reliable • Always There. Book the right ambulance in minutes
              and track it live from pickup to hospital.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="emergency" size="lg">
                <Link href="/book">
                  Book Ambulance <ArrowRight className="h-5 w-5" />
                </Link>
              </Button>
              <Button asChild size="lg" className="bg-white text-navy hover:bg-navy-50">
                <a href={`tel:${publicEnv.supportPhone}`}>
                  <Phone className="h-5 w-5 text-emergency" /> {publicEnv.supportPhone}
                </a>
              </Button>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur">
            <p className="text-sm font-semibold uppercase tracking-widest text-emergency">SERVICEASY promise</p>
            <ul className="mt-5 space-y-4">
              {['Nearest verified responder dispatched', 'Live GPS tracking for your family', 'Transparent fare before you pay'].map(
                (item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-white">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emergency" />
                    {item}
                  </li>
                )
              )}
            </ul>
          </div>
        </div>
      </section>
      <section className="border-t border-navy-100 bg-surface/50 py-16">
        <div className="container">
          <div className="text-center">
            <h2 className="text-2xl font-bold sm:text-3xl">Everything you need, in one place</h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-navy-500">
              Understand the booking flow, compare ambulance types, find a hospital, or reach our support team before
              you make a request.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { href: '/how-it-works', label: 'How it works', detail: 'Four clear steps from pin to pickup.', icon: BookOpen },
                { href: '/ambulances', label: 'Ambulance types', detail: 'Find the right level of care.', icon: Ambulance },
                { href: '/hospitals', label: 'Hospitals we cover', detail: 'See nearby facilities and coverage.', icon: Building2 },
                { href: '/contact', label: 'Support 24/7', detail: 'Talk to a real person any time.', icon: LifeBuoy }
              ] as { href: string; label: string; detail: string; icon: LucideIcon }[]
            ).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-xl border border-navy-100 bg-white p-5 transition hover:border-emergency-200 hover:shadow-card"
              >
                <item.icon className="h-6 w-6 text-emergency" />
                <p className="mt-4 font-bold text-navy group-hover:text-emergency">{item.label}</p>
                <p className="mt-1 text-xs text-navy-500">{item.detail}</p>
                <ArrowUpRight className="mt-3 h-4 w-4 text-navy-300 transition group-hover:text-emergency" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
