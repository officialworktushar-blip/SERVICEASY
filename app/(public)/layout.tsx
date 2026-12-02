import { Phone } from 'lucide-react';
import { ChatWidget } from '@/components/shared/chat-widget';
import { SiteHeader } from '@/components/shared/site-header';
import { SiteFooter } from '@/components/shared/site-footer';
import { publicEnv } from '@/lib/env';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const tel = `tel:${publicEnv.supportPhone.replace(/[^\d+]/g, '')}`;

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[110] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to content
      </a>
      <SiteHeader />
      <div id="main-content" className="min-h-[60vh]">
        {children}
      </div>
      <SiteFooter />
      <a
        href={tel}
        aria-label={`Call ${publicEnv.supportPhone}`}
        className="fixed bottom-6 right-6 z-50 inline-flex items-center gap-2 rounded-full bg-emergency px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emergency/90"
      >
        <Phone className="h-5 w-5" />
        <span>Call Now</span>
      </a>
      <ChatWidget />
    </>
  );
}
