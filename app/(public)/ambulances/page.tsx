import Link from 'next/link';
import {
  Ambulance,
  ArrowRight,
  Baby,
  HeartPulse,
  Plane,
  Snowflake,
  Truck,
  Wind,
  type LucideIcon
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { publicEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { formatCurrency } from '@/lib/utils';

export const metadata = {
  title: 'Ambulance types',
  description:
    'Compare SERVICEASY ambulance categories from basic life support to ICU, neonatal, mortuary and air transport, then book the care you need.'
};

type AmbulanceType = {
  id: string;
  name: string;
  description: string;
  icon: string;
  basePrice: number;
  perKmPrice: number;
  enquiryOnly: boolean;
};

const fallbackTypes: AmbulanceType[] = [
  {
    id: 'bls',
    name: 'BLS Ambulance',
    description: 'Basic life support with trained attendants for stable patient transport and first response.',
    icon: 'ambulance',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: false
  },
  {
    id: 'als',
    name: 'ALS Ambulance',
    description: 'Advanced life support with cardiac monitoring and equipment for patients needing closer care.',
    icon: 'heart-pulse',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: false
  },
  {
    id: 'icu-ventilator',
    name: 'ICU / Ventilator',
    description: 'Critical care ambulance with ventilator support and an ICU-trained crew for high-dependency transfers.',
    icon: 'activity',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: false
  },
  {
    id: 'patient-transport',
    name: 'Patient Transport',
    description: 'Comfortable non-emergency travel for follow-up appointments, discharge and inter-city transfers.',
    icon: 'truck',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: false
  },
  {
    id: 'neonatal',
    name: 'Neonatal Ambulance',
    description: 'Newborn transport with temperature control and specialised handling for delicate infants.',
    icon: 'baby',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: false
  },
  {
    id: 'freezer-mortuary',
    name: 'Freezer / Mortuary Van',
    description: 'Dignified covered transport with refrigeration for long-distance transfers and handovers.',
    icon: 'snowflake',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: false
  },
  {
    id: 'air-ambulance',
    name: 'Air Ambulance',
    description: 'Coordinated air transfer for long distances. Our team confirms availability, route and a custom quote.',
    icon: 'plane',
    basePrice: 0,
    perKmPrice: 0,
    enquiryOnly: true
  }
];

const icons: Record<string, LucideIcon> = {
  ambulance: Ambulance,
  'heart-pulse': HeartPulse,
  activity: HeartPulse,
  wind: Wind,
  truck: Truck,
  baby: Baby,
  snowflake: Snowflake,
  plane: Plane
};

async function loadAmbulanceTypes(): Promise<AmbulanceType[]> {
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from('ambulance_categories')
      .select('id, name, description, icon, base_price, per_km_price, is_enquiry_only')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (!data || data.length === 0) return fallbackTypes;

    return data.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description || 'Our operations team will confirm the exact facilities for this category.',
      icon: row.icon,
      basePrice: Number(row.base_price ?? 0),
      perKmPrice: Number(row.per_km_price ?? 0),
      enquiryOnly: Boolean(row.is_enquiry_only)
    }));
  } catch {
    return fallbackTypes;
  }
}

export default async function AmbulancesPage() {
  const types = await loadAmbulanceTypes();

  return (
    <>
      <section className="bg-gradient-to-br from-navy-900 via-navy to-navy-800 py-16 text-white">
        <div className="container max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Our fleet</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">The right vehicle for the right care</h1>
          <p className="mt-5 text-base text-navy-100 sm:text-lg">
            Choose a category based on the patient&apos;s condition and the distance involved. Every paid booking is
            dispatched to a verified responder, with the fare shown before payment.
          </p>
          <Button asChild variant="emergency" size="lg" className="mt-8">
            <Link href="/book">
              Book Ambulance <ArrowRight className="h-5 w-5" />
            </Link>
          </Button>
        </div>
      </section>

      <section className="container py-14">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {types.map((type) => {
            const Icon = icons[type.icon] || Ambulance;
            return (
              <Card key={type.id} className="flex flex-col">
                <CardHeader className="flex flex-row items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emergency-50 text-emergency">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <CardTitle className="text-lg">{type.name}</CardTitle>
                    {type.enquiryOnly && <Badge variant="warning" className="mt-2">Enquiry only</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col">
                  <CardDescription className="text-sm leading-relaxed">{type.description}</CardDescription>
                  {!type.enquiryOnly && (
                    <p className="mt-4 text-xs font-medium text-navy-500">
                      Starts at {formatCurrency(type.basePrice)} · {formatCurrency(type.perKmPrice)} per km
                    </p>
                  )}
                  <Button asChild variant="outline" className="mt-6 w-full">
                    <Link href="/book">
                      {type.enquiryOnly ? 'Request a callback' : 'Book'} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-8 text-center text-sm text-navy-500">
          Need help choosing? Call our 24/7 support line at{' '}
          <a href={`tel:${publicEnv.supportPhone.replace(/[^\d+]/g, '')}`} className="font-semibold text-emergency">
            {publicEnv.supportPhone}
          </a>
          .
        </p>
      </section>
    </>
  );
}
