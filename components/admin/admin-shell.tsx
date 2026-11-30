'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Ambulance,
  Building2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Map,
  Menu,
  ScrollText,
  Settings,
  Tags,
  Users,
  X
} from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { logoutAction } from '@/lib/auth/actions';
import { cn } from '@/lib/utils';

const navigation = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/live-map', label: 'Live Map', icon: Map },
  { href: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
  { href: '/admin/ambulances', label: 'Ambulances', icon: Ambulance },
  { href: '/admin/responders', label: 'Responders', icon: Users },
  { href: '/admin/hospitals', label: 'Hospitals', icon: Building2 },
  { href: '/admin/categories', label: 'Categories', icon: Tags },
  { href: '/admin/payments', label: 'Payments', icon: CreditCard },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
  { href: '/admin/audit', label: 'Audit Log', icon: ScrollText }
];

export function AdminShell({
  children,
  userLabel,
  userEmail
}: {
  children: React.ReactNode;
  userLabel: string;
  userEmail?: string | null;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [drawerOpen]);

  const skipLink = (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[110] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
    >
      Skip to content
    </a>
  );

  if (pathname === '/admin/login') {
    return (
      <>
        {skipLink}
        <div id="main-content">{children}</div>
      </>
    );
  }

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`);

  const navItems = (onNavigate?: () => void) =>
    navigation.map((item) => {
      const Icon = item.icon;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition',
            isActive(item.href)
              ? 'bg-emergency-50 text-emergency-700'
              : 'text-navy-600 hover:bg-surface hover:text-navy'
          )}
          aria-current={isActive(item.href) ? 'page' : undefined}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {item.label}
        </Link>
      );
    });

  return (
    <div className="min-h-screen bg-surface">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-navy-100 bg-white lg:flex">
        <div className="border-b border-navy-100 px-5 py-4">
          <BrandLogo href="/admin" />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Admin navigation">
          {navItems()}
        </nav>
        <div className="border-t border-navy-100 p-3">
          <form action={logoutAction}>
            <Button type="submit" variant="ghost" className="w-full justify-start">
              Sign out
            </Button>
          </form>
        </div>
      </aside>

      {drawerOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-navy-900/50 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {drawerOpen && (
        <aside className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-navy-100 bg-white lg:hidden">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-4">
            <BrandLogo href="/admin" />
            <button
              type="button"
              className="rounded-md p-2 text-navy"
              aria-label="Close navigation"
              onClick={() => setDrawerOpen(false)}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Mobile admin navigation">
            {navItems(() => setDrawerOpen(false))}
          </nav>
          <div className="border-t border-navy-100 p-3">
            <form action={logoutAction}>
              <Button type="submit" variant="ghost" className="w-full justify-start">
                Sign out
              </Button>
            </form>
          </div>
        </aside>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-navy-100 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-md p-2 text-navy lg:hidden"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-navy-400">Workspace</p>
              <p className="text-sm font-semibold">Admin panel</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{userLabel}</p>
              {userEmail && <p className="text-xs text-navy-400">{userEmail}</p>}
            </div>
            <form action={logoutAction} className="hidden sm:block">
              <Button type="submit" variant="outline" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </header>
        <div id="main-content" className="p-4 lg:p-6">{children}</div>
      </div>
    </div>
  );
}
