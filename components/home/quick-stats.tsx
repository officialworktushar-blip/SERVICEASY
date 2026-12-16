import { Clock3, MapPinned, ReceiptIndianRupee, ShieldCheck, type LucideIcon } from 'lucide-react';

const stats: { label: string; detail: string; icon: LucideIcon }[] = [
  { label: '24/7 Service', detail: 'Always available, day and night', icon: Clock3 },
  { label: 'Live GPS Tracking', detail: 'Track your ambulance in real time', icon: MapPinned },
  { label: 'Verified Partners', detail: 'Approved ambulance vendors and crews', icon: ShieldCheck },
  { label: 'Transparent Pricing', detail: 'Fare shown before you pay', icon: ReceiptIndianRupee }
];

export function QuickStats() {
  return (
    <section className="border-b border-navy-100 bg-white py-8 sm:py-10" aria-label="Service highlights">
      <div className="container grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="flex items-start gap-3 rounded-xl border border-navy-100 bg-surface/60 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emergency-50 text-emergency">
              <stat.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-navy">{stat.label}</p>
              <p className="text-xs text-navy-500">{stat.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
