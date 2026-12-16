import {
  BadgeIndianRupee,
  Headset,
  MapPinned,
  ShieldCheck,
  Stethoscope,
  Timer,
  type LucideIcon
} from 'lucide-react';

const features: { title: string; detail: string; icon: LucideIcon }[] = [
  { title: 'Rapid dispatch', detail: 'We locate and notify the nearest available verified vendor fast.', icon: Timer },
  { title: 'GPS-tracked fleet', detail: 'Live location sharing from pickup to hospital handover.', icon: MapPinned },
  { title: 'Trained paramedics', detail: 'Verified crews trained for emergency care.', icon: Stethoscope },
  { title: 'Equipped ambulances', detail: 'Vehicles matched to the care level you need.', icon: ShieldCheck },
  { title: 'Transparent pricing', detail: 'See estimated fare and booking fee before you pay.', icon: BadgeIndianRupee },
  { title: '24/7 support', detail: 'Real people on call whenever you need help.', icon: Headset }
];

export function WhyChoose() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Why SERVICEASY</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Why choose SERVICEASY</h2>
          <p className="mt-3 text-sm text-navy-500 sm:text-base">Built for speed, safety, and clarity when it matters most.</p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="rounded-2xl border border-navy-100 bg-surface/40 p-6">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-emergency-50 text-emergency">
                <feature.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold not-italic text-navy">{feature.title}</h3>
              <p className="mt-2 text-sm text-navy-500">{feature.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
