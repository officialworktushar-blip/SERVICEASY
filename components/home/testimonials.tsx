import { Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const testimonials = [
  { name: 'A. Sharma', location: 'Mumbai', quote: 'The ambulance arrived quickly and the live tracking kept our family calm during a stressful moment.' },
  { name: 'R. Verma', location: 'Navi Mumbai', quote: 'Booking was simple, pricing was clear, and the driver coordinated with us on the phone the whole way.' },
  { name: 'S. Khan', location: 'Thane', quote: 'Professional responders and a clean ambulance. We reached the hospital without any confusion.' }
];

export function Testimonials() {
  return (
    <section className="bg-surface/40 py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Testimonials</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Trusted when it matters</h2>
          <Badge variant="secondary" className="mt-4">Sample reviews, replace with real customer feedback</Badge>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {testimonials.map((item) => (
            <figure key={item.name} className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
              <div className="flex gap-1 text-amber-400" aria-label="5 out of 5 stars">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-current" aria-hidden="true" />
                ))}
              </div>
              <blockquote className="mt-4 text-sm leading-relaxed text-navy-600">“{item.quote}”</blockquote>
              <figcaption className="mt-4 text-sm font-semibold text-navy">
                {item.name} <span className="font-normal text-navy-400">· {item.location}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
