'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function CheckoutRedirect({ href, seconds }: { href: string; seconds: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setTimeout(() => router.replace(href), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [href, router, seconds]);

  return null;
}
