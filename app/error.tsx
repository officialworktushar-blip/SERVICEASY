'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/shared/state';

export default function RouteError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') console.error(error);
  }, [error]);

  const reference = error.digest ? ` Reference: ${error.digest}.` : '';

  return (
    <div className="container py-16">
      <ErrorState
        title="Page unavailable"
        description={`We couldn't load this page. Please try again.${reference}`}
        retry={reset}
      />
    </div>
  );
}
