import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { ToastProvider } from '@/components/ui/toast';
import { PwaRegistrar } from '@/components/shared/pwa-registrar';
import { publicEnv } from '@/lib/env';

const siteUrl = new URL(publicEnv.siteUrl);
const title = 'SERVICEASY – Ambulance Support';
const description =
  'Book an ambulance in India with live dispatch and tracking. SERVICEASY is available 24/7 for fast, reliable ambulance support.';

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: title,
    template: '%s | SERVICEASY'
  },
  description,
  applicationName: 'SERVICEASY',
  keywords: ['ambulance', 'ambulance booking', 'emergency transport', 'patient transport', 'SERVICEASY'],
  authors: [{ name: 'SERVICEASY' }],
  creator: 'SERVICEASY',
  category: 'Medical transport',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/logo.webp',
    apple: '/logo.webp'
  },
  appleWebApp: {
    capable: true,
    title: 'SERVICEASY',
    statusBarStyle: 'default'
  },
  formatDetection: {
    telephone: true,
    address: false,
    email: false,
    date: false
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: 'SERVICEASY',
    title,
    description,
    images: [
      {
        url: '/logo.webp',
        width: 512,
        height: 512,
        alt: 'SERVICEASY ambulance support logo'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/logo.webp']
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1
    }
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
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
