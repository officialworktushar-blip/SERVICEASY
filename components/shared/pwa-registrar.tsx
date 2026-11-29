'use client';

import { useEffect } from 'react';

export type ServiceWorkerInstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export const INSTALL_EVENT = 'serviceasy:beforeinstallprompt';

export function PwaRegistrar() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((registration) => {
          registration.update().catch(() => undefined);
        })
        .catch(() => undefined);
    };

    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent(INSTALL_EVENT, { detail: event }));
    };

    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);

    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('load', register);
    };
  }, []);

  return null;
}
