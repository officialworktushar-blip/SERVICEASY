import Link from 'next/link';
import { ArrowRight, Clock3, Mail, MapPinned, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ContactForm } from '@/components/shared/contact-form';
import { publicEnv } from '@/lib/env';

export const metadata = {
  title: 'Contact us',
  description:
    'Reach the SERVICEASY support team 24/7 by phone or send a message for help with an ambulance booking.'
};

export default function ContactPage() {
  const phone = publicEnv.supportPhone;

  return (
    <>
      <section className="bg-gradient-to-br from-navy-900 via-navy to-navy-800 py-16 text-white">
        <div className="container max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Contact</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">We are here around the clock</h1>
          <p className="mt-5 text-base text-navy-100 sm:text-lg">
            Need an ambulance now, or have a question about a booking? Call the support line for an immediate answer,
            or send the details below and our team will follow up.
          </p>
          <Button asChild variant="emergency" size="lg" className="mt-8">
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
              <Phone className="h-5 w-5" /> Call Now: {phone}
            </a>
          </Button>
        </div>
      </section>

      <section className="container grid gap-8 py-14 lg:grid-cols-3">
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Phone className="h-4 w-4 text-emergency" /> 24/7 support line
              </CardTitle>
            </CardHeader>
            <CardContent>
              <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="text-lg font-bold text-navy hover:text-emergency">
                {phone}
              </a>
              <p className="mt-2 text-sm text-navy-500">Answered day and night, including holidays.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock3 className="h-4 w-4 text-emergency" /> Response time
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-navy-600">
                Phone calls are answered immediately. Messages are reviewed by the operations desk during the same
                working period; for a time-critical request, always call instead of waiting for a reply.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPinned className="h-4 w-4 text-emergency" /> Office
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-navy-600">
                SERVICEASY Operations Desk, Delhi NCR, India. Ask support for the exact reporting address linked to
                your booking before travel.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail className="h-4 w-4 text-emergency" /> Email
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-navy-600">
                Booking confirmations and refund notes are sent by email. Add your address in the form below and use
                the same one when you book so we can match your records quickly.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <ContactForm phone={phone} />
          <p className="mt-4 text-sm text-navy-500">
            Already have a booking token?{' '}
            <Link href="/how-it-works" className="font-semibold text-emergency hover:underline">
              See how tracking works <ArrowRight className="inline h-3.5 w-3.5" />
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
