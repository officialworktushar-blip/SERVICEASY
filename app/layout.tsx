import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { SiteHeader } from '@/components/shared/site-header';
import { SiteFooter } from '@/components/shared/site-footer';
import { ToastProvider } from '@/components/ui/toast';
import { PwaRegistrar } from '@/components/shared/pwa-registrar';

export const metadata: Metadata = {
  title: {
    default: 'SERVICEASY – Ambulance Support',
    template: '%s | SERVICEASY'
  },
  description:
    'Fast, reliable ambulance booking and live dispatch. Ambulance Support – Fast • Reliable • Always There. Available 24/7.',
  applicationName: 'SERVICEASY',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg'
  },
  appleWebApp: {
    capable: true,
    title: 'SERVICEASY',
    statusBarStyle: 'default'
  }
};

export const viewport: Viewport = {
  themeColor: '#14264A',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white">
        <ToastProvider>
          <PwaRegistrar />
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[110] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
          >
            Skip to content
          </a>
          <SiteHeader />
          <main id="main-content" className="min-h-[60vh]">
            {children}
          </main>
          <SiteFooter />
        </ToastProvider>
      </body>
    </html>
  );
}
