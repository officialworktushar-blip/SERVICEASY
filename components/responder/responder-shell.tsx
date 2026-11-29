'use client';

import { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClipboardList, Home, User, Wallet } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/lib/auth/actions';
import { createClient } from '@/lib/supabase/client';
import type { ResponderStatus } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

const navigation = [
  { href: '/responder', label: 'Home', icon: Home },
  { href: '/responder/trips', label: 'Trips', icon: ClipboardList },
  { href: '/responder/earnings', label: 'Earnings', icon: Wallet },
  { href: '/responder/profile', label: 'Profile', icon: User }
];

const standalonePaths = new Set([
  '/responder/login',
  '/responder/register',
  '/responder/pending',
  '/responder/rejected',
  '/responder/suspended'
]);

export function ResponderShell({
  children,
  userLabel,
  responderId,
  responderStatus
}: {
  children: React.ReactNode;
  userLabel: string;
  responderId?: string | null;
  responderStatus?: ResponderStatus | null;
}) {
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const lastLocationSentAt = useRef(0);

  useEffect(() => {
    if (!responderId) return;
    if (responderStatus !== 'available' && responderStatus !== 'busy') return;
    if (standalonePaths.has(pathname) || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        if (Date.now() - lastLocationSentAt.current < 10000) return;
        lastLocationSentAt.current = Date.now();

        const { error } = await supabase.rpc('upsert_responder_location', {
          p_lat: position.coords.latitude,
          p_lng: position.coords.longitude,
          p_heading: position.coords.heading,
          p_speed: position.coords.speed,
          p_accuracy: position.coords.accuracy
        });

        if (error) console.error('[responder] location update failed');
      },
      () => {
        console.error('[responder] location permission unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [pathname, responderId, responderStatus, supabase]);

  if (standalonePaths.has(pathname)) return <>{children}</>;

  return (
    <div className="min-h-screen bg-surface pb-24 md:pb-0">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-navy-100 bg-white px-4">
        <BrandLogo href="/responder" />
        <div className="flex items-center gap-3">
          <span className="hidden text-sm font-semibold sm:block">{userLabel}</span>
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl p-4">{children}</div>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-navy-100 bg-white shadow-card md:hidden"
        aria-label="Responder navigation"
      >
        {navigation.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/responder'
              ? pathname === '/responder'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold',
                active ? 'text-emergency' : 'text-navy-400'
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
