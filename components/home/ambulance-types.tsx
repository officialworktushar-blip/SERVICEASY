import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { AmbulanceImage } from '@/components/home/ambulance-image';
import type { HomeCategory } from '@/components/home/home-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';

type AmbulanceTypesProps = { categories: HomeCategory[] };

export function AmbulanceTypes({ categories }: AmbulanceTypesProps) {
  return (
    <section id="ambulances" className="scroll-mt-24 bg-surface/40 py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Our fleet</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Our Ambulance Types</h2>
          <p className="mt-3 text-sm text-navy-500 sm:text-base">
            Choose the right level of care. Transparent pricing is shown before you confirm payment.
          </p>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => (
            <Card key={category.id} className="flex h-full flex-col overflow-hidden">
              <div className="relative aspect-[4/3] w-full border-b border-navy-100 bg-navy-50">
                <AmbulanceImage slug={category.slug} name={category.name} />
              </div>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="text-lg leading-tight">{category.name}</CardTitle>
                  {category.is_enquiry_only ? <Badge variant="warning">Enquiry only</Badge> : null}
                </div>
                <CardDescription className="text-sm leading-relaxed text-navy-500">{category.description}</CardDescription>
              </CardHeader>
              <CardContent className="mt-auto flex flex-col gap-4">
                <p className="text-sm font-semibold text-navy">
                  {category.is_enquiry_only
                    ? 'Custom quote after enquiry'
                    : `Starting from ${formatCurrency(category.base_price)}`}
                  {!category.is_enquiry_only ? (
                    <span className="ml-1 text-xs font-normal text-navy-400">
                      + {formatCurrency(category.per_km_price)}/km
                    </span>
                  ) : null}
                </p>
                <Button asChild variant={category.is_enquiry_only ? 'outline' : 'emergency'} className="w-full">
                  <Link href={`/book?category=${encodeURIComponent(category.slug)}`}>
                    {category.is_enquiry_only ? 'Request callback' : 'Book this ambulance'}{' '}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
