import Link from 'next/link';
import { ArrowRight, CreditCard, MapPin, Navigation, Phone, Radio, ShieldCheck, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { publicEnv } from '@/lib/env';

export const metadata = {
  title: 'How it works',
  description:
    'See how SERVICEASY books the right ambulance, confirms your payment and tracks your ambulance live from pickup to hospital.'
};

const steps: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: MapPin,
    title: 'Choose your pickup',
    description:
      'Share your pickup point by GPS, by searching an address, or by dragging the pin. We reverse-geocode the exact spot so the crew knows where to find you.'
  },
  {
    icon: Navigation,
    title: 'Choose ambulance and hospital',
    description:
      'Pick the care level you need and the receiving hospital, or drop a pin for a different destination. The fare is calculated on the server before you commit.'
  },
  {
    icon: CreditCard,
    title: 'Pay a small booking fee',
    description:
      'A transparent booking fee reserves the nearest available verified ambulance through secure Razorpay checkout. The remaining trip fare is settled directly after pickup.'
  },
  {
    icon: Radio,
    title: 'Track your ambulance live',
    description:
      'Your tracking link shows dispatch, arrival and trip progress in real time. Share it with family so everyone knows exactly when help will arrive.'
  }
];

const faqs = [
  {
    question: 'Do I need an account to book?',
    answer:
      'No. You can book as a guest with a name and phone number. Your private tracking link is created immediately after the booking fee is confirmed.'
  },
  {
    question: 'How is the fare calculated?',
    answer:
      'The quote uses the ambulance category, base price, per-kilometre rate and the distance between your pickup pin and the destination. Nothing is added silently at the end.'
  },
  {
    question: 'What happens if no ambulance is available?',
    answer:
      'The booking stays visible to nearby verified ambulance partners. If nobody accepts, the booking is cancelled and the booking fee is refunded through the original payment method.'
  },
  {
    question: 'Can I change the hospital later?',
    answer:
      'Yes. Tell the crew when they call, or contact support. The final destination is confirmed with the patient or family at pickup.'
  },
  {
    question: 'Is live tracking available on every booking?',
    answer:
      'Every paid booking gets a token-based tracking link once an ambulance is assigned. It never exposes your full address or phone number publicly.'
  },
  {
    question: 'What if I need help right now?',
    answer:
      `Call ${publicEnv.supportPhone} directly. Our support line is answered 24/7 and is the fastest route for time-critical emergencies.`
  }
];

export default function HowItWorksPage() {
  return (
    <>
      <section className="bg-gradient-to-br from-navy-900 via-navy to-navy-800 py-16 text-white">
        <div className="container max-w-3xl">
          <Badge variant="emergency" className="mb-5 gap-1.5 px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Simple, transparent, 24/7
          </Badge>
          <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">
            From request to pickup in four clear steps
          </h1>
          <p className="mt-5 text-base text-navy-100 sm:text-lg">
            SERVICEASY keeps the process short when every minute matters. Book in a few taps, pay a small verified
            booking fee, and follow your ambulance all the way to the hospital.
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
      </section>

      <section className="container py-14">
        <h2 className="text-2xl font-bold sm:text-3xl">The booking flow</h2>
        <p className="mt-2 max-w-2xl text-sm text-navy-500">
          Each step is saved while you move through the form, so a refresh or a poor connection will not lose your place.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {steps.map((step, index) => (
            <Card key={step.title}>
              <CardHeader className="flex flex-row items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-emergency-50 text-emergency">
                  <step.icon className="h-6 w-6" />
                </span>
                <div>
                  <Badge variant="secondary" className="mb-2">Step {index + 1}</Badge>
                  <CardTitle>{step.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed">{step.description}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-t border-navy-100 bg-surface/50 py-14">
        <div className="container max-w-3xl">
          <h2 className="text-2xl font-bold sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-6 space-y-4">
            {faqs.map((faq) => (
              <Card key={faq.question}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{faq.question}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-navy-600">{faq.answer}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="mt-8 rounded-xl bg-navy p-6 text-white sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <h3 className="text-lg font-bold">Ready when you are</h3>
              <p className="mt-1 text-sm text-navy-100">Book now or call our 24/7 support line for urgent help.</p>
            </div>
            <Button asChild variant="emergency" className="mt-4 shrink-0 sm:mt-0">
              <Link href="/book">Book Ambulance <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
