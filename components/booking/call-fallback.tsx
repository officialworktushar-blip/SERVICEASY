import { PhoneCall } from 'lucide-react';

export function CallFallback({ phone }: { phone: string }) {
  const tel = phone.replace(/[^\d+]/g, '');
  return (
    <a
      href={`tel:${tel}`}
      className="sticky top-16 z-10 flex items-center justify-between gap-3 rounded-lg border border-emergency-200 bg-emergency-50 px-4 py-3 text-sm font-semibold text-emergency-800 shadow-sm"
    >
      <span className="flex items-center gap-2">
        <PhoneCall className="h-4 w-4" /> Need help now? Call us directly
      </span>
      <span className="underline decoration-emergency-300 underline-offset-2">{phone}</span>
    </a>
  );
}
