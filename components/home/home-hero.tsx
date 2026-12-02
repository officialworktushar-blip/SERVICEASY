import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Phone, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SITE_CONFIG } from '@/lib/config';

const trustItems = ['Fast response', 'GPS tracked', 'Verified drivers'];

export function HomeHero() {
  return (
    <section className="bg-gradient-to-br from-navy-900 via-navy to-navy-800 py-16 text-white sm:py-20">
      <div className="container grid items-center gap-10 lg:grid-cols-2">
        <div>
          <Badge variant="emergency" className="mb-5 gap-1.5 px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Available 24/7, every day
          </Badge>
          <h1 className="text-4xl font-extrabold italic leading-tight sm:text-5xl lg:text-6xl">
            Help is on the way, <span className="text-emergency">fast.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base text-navy-100 sm:text-lg">
            SERVICEASY connects you to the right ambulance in minutes. Book online, track live GPS, and reach the
            hospital with confidence.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="emergency" size="lg">
              <Link href="/book">
                Book Ambulance <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" className="bg-white text-navy hover:bg-navy-50">
              <a href={`tel:${SITE_CONFIG.supportPhone}`}>
                <Phone className="h-5 w-5 text-emergency" aria-hidden="true" /> Call Now
              </a>
            </Button>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2" aria-label="Trust highlights">
            {trustItems.map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm text-navy-100">
                <ShieldCheck className="h-4 w-4 text-emergency-300" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="relative mb-6 overflow-hidden rounded-2xl border border-white/10">
            <Image
              src="/Hero.png"
              alt="SERVICEASY ambulance on the road"
              width={1672}
              height={941}
              priority
              className="h-auto w-full object-cover"
            />
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">SERVICEASY promise</p>
          <ul className="mt-5 space-y-4">
            {[
              'Nearest verified responder dispatched',
              'Live GPS tracking for your family',
              'Transparent fare before you pay'
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-white">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emergency" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-6 rounded-lg bg-white/10 px-4 py-3 text-xs text-navy-100">
            Emergency? Call{' '}
            <a href={`tel:${SITE_CONFIG.supportPhone}`} className="font-semibold text-white underline">
              {SITE_CONFIG.supportPhone}
            </a>{' '}
            for immediate assistance.
          </p>
          </div>
        </div>
      </div>
    </section>
  );
}
