'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { INSTALL_EVENT, type ServiceWorkerInstallEvent } from '@/components/shared/pwa-registrar';

export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<ServiceWorkerInstallEvent | null>(null);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    const onPrompt = (event: Event) => {
      setPromptEvent((event as CustomEvent<ServiceWorkerInstallEvent>).detail);
    };
    window.addEventListener(INSTALL_EVENT, onPrompt);
    return () => window.removeEventListener(INSTALL_EVENT, onPrompt);
  }, []);

  if (!promptEvent) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        void promptEvent.prompt().then(() => setPromptEvent(null));
      }}
    >
      <Download className="h-4 w-4" />
      Install app
    </Button>
  );
}
