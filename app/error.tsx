'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { publicEnv } from '@/lib/env';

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

  return (
    <main className="container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-emergency">500</p>
      <h1 className="mt-3 text-3xl font-bold text-navy">We need a moment</h1>
      <p className="mt-2 max-w-md text-sm text-navy-400">
        Something went wrong on our side. Your booking is safe; please try again or call support for urgent help.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/">Go to Home</Link>
        </Button>
        <Button asChild variant="outline">
          <a href={`tel:${publicEnv.supportPhone.replace(/[^\d+]/g, '')}`}>
            <Phone className="h-4 w-4 text-emergency" /> Call {publicEnv.supportPhone}
          </a>
        </Button>
      </div>
    </main>
  );
}
