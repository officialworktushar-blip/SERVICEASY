import Link from 'next/link';
import { ArrowRight, Building2, ShieldCheck } from 'lucide-react';
import type { HomeHospital } from '@/components/home/home-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type HospitalsPreviewProps = { hospitals: HomeHospital[] };

export function HospitalsPreview({ hospitals }: HospitalsPreviewProps) {
  return (
    <section className="bg-surface/40 py-16 sm:py-20">
      <div className="container">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Network</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Hospitals we cover</h2>
            <p className="mt-3 text-sm text-navy-500 sm:text-base">We coordinate with emergency-ready hospitals across the region.</p>
          </div>
          <Button asChild variant="outline">
            <Link href="/hospitals">
              View all hospitals <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
        {hospitals.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-navy-200 bg-white p-8 text-center text-sm text-navy-500">
            Hospital network information is being updated. Call our support team for help finding the nearest facility.
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hospitals.map((hospital) => (
              <div key={hospital.id} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy-50 text-navy">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-navy">{hospital.name}</p>
                    <p className="mt-1 text-xs text-navy-500">{hospital.type}</p>
                  </div>
                </div>
                {hospital.emergency_available ? (
                  <Badge variant="success" className="mt-4 gap-1">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Emergency available
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="mt-4">Contact for availability</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
