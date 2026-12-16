import { ChevronDown } from 'lucide-react';

const faqs = [
  { q: 'What is the booking fee?', a: 'A small booking fee is charged to confirm dispatch. The estimated fare is shown before you pay, and the remaining amount is handled as per the trip details.' },
  { q: 'How do payments work?', a: 'You pay the booking fee securely online during booking. Any additional fare details are communicated transparently before and during the trip.' },
  { q: 'How are ambulance partners verified?', a: 'Vendors and their ambulances go through an approval process, including document checks and vehicle verification, before they can accept bookings on SERVICEASY.' },
  { q: 'Can I cancel a booking?', a: 'Yes. Cancellation and refund eligibility depend on the booking status and timing. Please review the refund policy or contact support for assistance.' },
  { q: 'Can I track my ambulance?', a: 'Yes. After booking, you get live GPS tracking so you can follow the ambulance from pickup to the hospital.' },
  { q: 'Which areas do you serve?', a: 'We currently focus on Mumbai and nearby areas, and we are expanding. Check the service areas section or contact support to confirm coverage.' }
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 bg-white py-16 sm:py-20">
      <div className="container max-w-4xl">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">FAQ</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Frequently asked questions</h2>
        </div>
        <div className="mt-10 space-y-3">
          {faqs.map((faq) => (
            <details key={faq.q} className="group rounded-xl border border-navy-100 bg-surface/30 p-4 sm:p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-navy [&::-webkit-details-marker]:hidden">
                <span>{faq.q}</span>
                <ChevronDown className="h-5 w-5 shrink-0 text-navy-400 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-navy-500">{faq.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
