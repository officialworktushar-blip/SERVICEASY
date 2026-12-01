import Link from 'next/link';
import { ArrowRight, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SITE_CONFIG } from '@/lib/config';

export function FinalCta() {
  return (
    <section className="bg-navy-900 py-16 text-white sm:py-20">
      <div className="container text-center">
        <h2 className="text-3xl font-bold sm:text-4xl">Need an ambulance right now?</h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm text-navy-100 sm:text-base">
          Book online in minutes or call our 24/7 support team. We are ready to dispatch the nearest verified responder.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild variant="emergency" size="lg">
            <Link href="/book">
              Book Ambulance Now <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" className="bg-white text-navy hover:bg-navy-50">
            <a href={`tel:${SITE_CONFIG.supportPhone}`}>
              <Phone className="h-5 w-5 text-emergency" aria-hidden="true" /> {SITE_CONFIG.supportPhone}
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
