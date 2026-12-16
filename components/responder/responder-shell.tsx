'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClipboardList, Home } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { InstallAppButton } from '@/components/shared/install-app-button';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/lib/auth/actions';
import { cn } from '@/lib/utils';

const navigation = [
  { href: '/responder', label: 'Home', icon: Home },
  { href: '/responder/trips', label: 'Trips', icon: ClipboardList }
];

const standalonePaths = new Set(['/responder/login', '/responder/register']);

export function ResponderShell({
  children,
  userLabel
}: {
  children: React.ReactNode;
  userLabel: string;
}) {
  const pathname = usePathname();
  const isStandalone = standalonePaths.has(pathname);

  const skipLink = (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[110] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
    >
      Skip to content
    </a>
  );

  if (isStandalone) {
    return (
      <>
        {skipLink}
        <div id="main-content">{children}</div>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-surface pb-24 md:pb-0">
      {skipLink}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-navy-100 bg-white px-4">
        <BrandLogo href="/responder" />
        <div className="flex items-center gap-3">
          <nav className="hidden items-center gap-1 md:flex" aria-label="Responder navigation">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/responder' ? pathname === '/responder' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm font-semibold',
                    active ? 'bg-emergency-50 text-emergency-700' : 'text-navy-600 hover:bg-surface'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <InstallAppButton />
          <span className="hidden text-sm font-semibold sm:block">{userLabel}</span>
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </header>
      <div id="main-content" className="mx-auto w-full max-w-3xl p-4">{children}</div>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 border-t border-navy-100 bg-white shadow-card md:hidden"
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
