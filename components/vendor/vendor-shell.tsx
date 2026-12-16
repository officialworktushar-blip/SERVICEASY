'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Ambulance, ClipboardList, LayoutDashboard, LogOut, User } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/lib/auth/actions';
import { approvalStatusLabel } from '@/lib/vendor-documents';
import { vendorAccessRedirect, vendorPaths } from '@/lib/vendor-access';
import type { ApprovalStatus } from '@/lib/supabase/types';
import { cn, titleCase } from '@/lib/utils';

const navigation = [
  { href: vendorPaths.home, label: 'Dashboard', icon: LayoutDashboard },
  { href: vendorPaths.ambulances, label: 'Ambulances', icon: Ambulance },
  { href: vendorPaths.bookings, label: 'Bookings', icon: ClipboardList },
  { href: vendorPaths.profile, label: 'Profile', icon: User }
];

function isActive(pathname: string, href: string) {
  if (href === vendorPaths.home) return pathname === vendorPaths.home;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function VendorShell({
  children,
  businessName,
  email,
  approvalStatus
}: {
  children: React.ReactNode;
  businessName: string;
  email: string | null;
  approvalStatus: ApprovalStatus;
}) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const redirectTo = vendorAccessRedirect(pathname, approvalStatus);
    if (redirectTo && redirectTo !== pathname) router.replace(redirectTo);
  }, [approvalStatus, pathname, router]);

  return (
    <div className="min-h-screen bg-surface pb-24 md:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[110] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-20 border-b border-navy-100 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4">
          <BrandLogo href={vendorPaths.home} />
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-semibold">{businessName}</p>
              <p className="truncate text-xs text-navy-400">{email || 'Partner account'}</p>
            </div>
            <Badge
              variant={
                approvalStatus === 'approved'
                  ? 'success'
                  : approvalStatus === 'rejected' || approvalStatus === 'suspended'
                    ? 'emergency'
                    : 'warning'
              }
            >
              <span className="hidden sm:inline">{titleCase(approvalStatus)}</span>
              <span className="sm:hidden">{approvalStatusLabel(approvalStatus)}</span>
            </Badge>
            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="icon" aria-label="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
        <nav className="hidden border-t border-navy-100 md:block" aria-label="Vendor navigation">
          <div className="mx-auto flex w-full max-w-5xl gap-1 px-4">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold',
                    active
                      ? 'border-emergency text-emergency-700'
                      : 'border-transparent text-navy-600 hover:text-emergency'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl p-4">
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-navy-100 bg-white shadow-card md:hidden"
        aria-label="Vendor navigation"
      >
        {navigation.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href);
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
