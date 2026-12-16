import { AlertTriangle } from 'lucide-react';

const tips = [
  'Call for help immediately and share your exact location or a nearby landmark.',
  'Keep the patient calm, still, and comfortable while waiting for the ambulance.',
  'Do not give food, drink, or medication unless a medical professional advises it.',
  'Keep essential documents, ID, and any current medications ready if possible.',
  'Clear a path for the ambulance crew and have someone guide them to the patient.'
];

export function EmergencyGuidance() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className="container">
        <div className="mx-auto max-w-4xl rounded-2xl border border-emergency-100 bg-emergency-50/40 p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emergency text-white">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-emergency">Emergency guidance</p>
              <h2 className="mt-1 text-2xl font-bold sm:text-3xl">What to do in a medical emergency</h2>
            </div>
          </div>
          <ol className="mt-6 space-y-3">
            {tips.map((tip, index) => (
              <li key={tip} className="flex gap-3 rounded-lg bg-white p-4 text-sm text-navy-700 shadow-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">
                  {index + 1}
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-xs text-navy-500">
            Disclaimer: This is general guidance, not medical advice. In a life-threatening emergency, call local
            emergency services or SERVICEASY support immediately.
          </p>
        </div>
      </div>
    </section>
  );
}
