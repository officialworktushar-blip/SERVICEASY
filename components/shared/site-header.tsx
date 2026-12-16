'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, Phone, ShieldCheck, X } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { createClient } from '@/lib/supabase/client';
import { publicEnv } from '@/lib/env';
import { cn } from '@/lib/utils';

const links = [
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#ambulances', label: 'Ambulances' },
  { href: '/hospitals', label: 'Hospitals' },
  { href: '/#faq', label: 'FAQ' },
  { href: '/contact', label: 'Contact' }
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function loadSession() {
      try {
        const { data } = await supabase.auth.getUser();
        if (active) setSignedIn(Boolean(data.user));
      } catch {
        if (active) setSignedIn(false);
      }
    }

    void loadSession();
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-100 bg-white/95 backdrop-blur">
      <div className="container flex h-16 items-center justify-between gap-4">
        <BrandLogo />

        <nav className="hidden items-center gap-6 lg:flex" aria-label="Main navigation">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-navy-600 transition hover:text-emergency"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <a
            href={`tel:${publicEnv.supportPhone}`}
            className="flex items-center gap-1.5 text-sm font-semibold text-navy"
          >
            <Phone className="h-4 w-4 text-emergency" />
            {publicEnv.supportPhone}
          </a>
          <Badge variant="emergency" className="gap-1">
            <ShieldCheck className="h-3 w-3" /> 24/7
          </Badge>
          <Link href="/vendor/register" className="text-xs font-semibold text-navy-600 hover:text-emergency">
            Become a Partner
          </Link>
          <Link href="/vendor/login" className="text-xs font-semibold text-navy-600 hover:text-emergency">
            Partner Login
          </Link>
          {signedIn ? (
            <Link href="/book" className="text-xs font-semibold text-navy-600 hover:text-emergency">
              Book a trip
            </Link>
          ) : (
            <Link href="/login" className="text-xs font-semibold text-navy-600 hover:text-emergency">
              Sign in
            </Link>
          )}
          <Button asChild variant="emergency" size="sm" className="h-10 px-4">
            <Link href="/book">Book Ambulance</Link>
          </Button>
        </div>

        <button
          type="button"
          className="rounded-md p-2 text-navy md:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      <div className={cn('border-t border-navy-100 bg-white md:hidden', open ? 'block' : 'hidden')}>
        <nav className="container flex flex-col gap-1 py-3" aria-label="Mobile navigation">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-2.5 text-sm font-medium hover:bg-surface"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/vendor/register"
            onClick={() => setOpen(false)}
            className="rounded-md px-2 py-2.5 text-sm font-medium hover:bg-surface"
          >
            Become a Partner
          </Link>
          <Link
            href="/vendor/login"
            onClick={() => setOpen(false)}
            className="rounded-md px-2 py-2.5 text-sm font-medium hover:bg-surface"
          >
            Partner Login
          </Link>
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="rounded-md px-2 py-2.5 text-sm font-medium hover:bg-surface"
          >
            Login
          </Link>
          <Button asChild variant="emergency" className="mt-2">
            <Link href="/book" onClick={() => setOpen(false)}>
              Book Ambulance
            </Link>
          </Button>
          <a href={`tel:${publicEnv.supportPhone}`} className="mt-2 flex items-center justify-center gap-2 text-sm font-semibold">
            <Phone className="h-4 w-4 text-emergency" /> Call {publicEnv.supportPhone}
          </a>
        </nav>
      </div>
    </header>
  );
}
