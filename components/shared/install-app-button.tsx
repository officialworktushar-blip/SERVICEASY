'use client';

import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { INSTALL_EVENT, type ServiceWorkerInstallEvent } from '@/components/shared/pwa-registrar';

export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<ServiceWorkerInstallEvent | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    const onPrompt = (event: Event) => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : null;
      if (
        detail &&
        typeof detail === 'object' &&
        'prompt' in detail &&
        typeof detail.prompt === 'function'
      ) {
        setPromptEvent(detail as ServiceWorkerInstallEvent);
      }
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
        void promptEvent
          .prompt()
          .catch(() => undefined)
          .then(() => {
            if (mountedRef.current) setPromptEvent(null);
          });
      }}
    >
      <Download className="h-4 w-4" />
      Install app
    </Button>
  );
}
