'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/shared/state';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container py-16">
      <ErrorState description={error.message || 'Please try again in a moment.'} retry={reset} />
    </div>
  );
}
