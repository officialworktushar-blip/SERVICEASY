import { ClipboardCheck, CreditCard, MapPin, Truck, type LucideIcon } from 'lucide-react';

const steps: { title: string; detail: string; icon: LucideIcon }[] = [
  { title: 'Choose pickup', detail: 'Pin your pickup location or enter the address.', icon: MapPin },
  { title: 'Choose ambulance & hospital', detail: 'Select the right ambulance type and destination.', icon: Truck },
  { title: 'Pay small booking fee', detail: 'Confirm with a transparent booking fee before dispatch.', icon: CreditCard },
  { title: 'Track live', detail: 'Follow the ambulance live from pickup to hospital.', icon: ClipboardCheck }
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 bg-surface/40 py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Simple process</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">How it works</h2>
          <p className="mt-3 text-sm text-navy-500 sm:text-base">Four clear steps from request to care.</p>
        </div>
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="relative rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
              <span className="absolute -top-3 left-6 grid h-7 w-7 place-items-center rounded-full bg-emergency text-xs font-bold text-white">
                {index + 1}
              </span>
              <span className="mt-2 grid h-12 w-12 place-items-center rounded-xl bg-navy-50 text-navy">
                <step.icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold not-italic text-navy">{step.title}</h3>
              <p className="mt-2 text-sm text-navy-500">{step.detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
