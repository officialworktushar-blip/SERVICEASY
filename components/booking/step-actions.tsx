'use client';

import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function StepActions({
  onBack,
  onNext,
  nextLabel = 'Continue',
  disabled = false,
  busy = false
}: {
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      {onBack ? (
        <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
      ) : (
        <span />
      )}
      <Button type="button" variant="emergency" onClick={onNext} disabled={disabled || busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {busy ? 'Working…' : nextLabel}
        {!busy ? <ArrowRight className="h-4 w-4" /> : null}
      </Button>
    </div>
  );
}
