import { MapPin } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/config';

export function ServiceAreas() {
  return (
    <section className="bg-surface/40 py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Coverage</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Service areas</h2>
          <p className="mt-3 text-sm text-navy-500 sm:text-base">Currently serving key cities in {SITE_CONFIG.defaultCity}.</p>
        </div>
        <ul className="mt-8 flex flex-wrap justify-center gap-3" aria-label="Service areas">
          {SITE_CONFIG.serviceAreas.map((area) => (
            <li
              key={area}
              className="inline-flex items-center gap-2 rounded-full border border-navy-100 bg-white px-4 py-2 text-sm font-medium text-navy shadow-sm"
            >
              <MapPin className="h-4 w-4 text-emergency" aria-hidden="true" />
              {area}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
