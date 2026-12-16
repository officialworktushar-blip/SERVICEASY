import Link from 'next/link';
import { Phone, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/shared/brand-logo';
import { publicEnv } from '@/lib/env';

const columns = [
  {
    title: 'Service',
    links: [
      { href: '/book', label: 'Book an ambulance' },
      { href: '/how-it-works', label: 'How it works' },
      { href: '/ambulances', label: 'Ambulance types' },
      { href: '/hospitals', label: 'Hospitals we cover' }
    ]
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About SERVICEASY' },
      { href: '/contact', label: 'Contact us' },
      { href: '/vendor/register', label: 'Become a Partner' },
      { href: '/vendor/login', label: 'Partner Login' },
      { href: '/responder', label: 'Driver panel' },
      { href: '/admin', label: 'Admin panel' }
    ]
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/terms', label: 'Terms of service' },
      { href: '/refund-policy', label: 'Refund policy' }
    ]
  }
];

export function SiteFooter() {
  return (
    <footer className="border-t border-navy-100 bg-navy-900 text-white">
      <div className="container grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <BrandLogo />
          <p className="mt-4 max-w-sm text-sm text-navy-200">
            Ambulance Support – Fast • Reliable • Always There. Emergency and non-emergency patient
            transport, dispatched to the nearest available verified ambulance partner.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a
              href={`tel:${publicEnv.supportPhone}`}
              className="inline-flex items-center gap-2 rounded-md bg-emergency px-4 py-2 text-sm font-semibold"
            >
              <Phone className="h-4 w-4" /> {publicEnv.supportPhone}
            </a>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-xs">
              <ShieldCheck className="h-3.5 w-3.5" /> Available 24/7
            </span>
          </div>
        </div>

        {columns.map((column) => (
          <div key={column.title}>
            <h3 className="mb-4 text-sm font-bold text-white">{column.title}</h3>
            <ul className="space-y-2.5">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-navy-200 transition hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container flex flex-col gap-2 py-5 text-xs text-navy-200 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} SERVICEASY. All rights reserved.</span>
          <span>Emergency? Call {publicEnv.supportPhone} immediately.</span>
        </div>
      </div>
    </footer>
  );
}
