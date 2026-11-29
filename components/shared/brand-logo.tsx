'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Ambulance } from 'lucide-react';
import { cn } from '@/lib/utils';

export function BrandLogo({
  className,
  imageClassName,
  showText = true,
  href = '/'
}: {
  className?: string;
  imageClassName?: string;
  showText?: boolean;
  href?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <Link href={href} className={cn('flex items-center gap-2.5', className)} aria-label="SERVICEASY home">
      {!failed ? (
        <img
          src="/logo.png"
          alt="SERVICEASY logo"
          width={44}
          height={44}
          onError={() => setFailed(true)}
          className={cn('h-11 w-11 object-contain', imageClassName)}
        />
      ) : (
        <span className="grid h-11 w-11 place-items-center rounded-full bg-emergency text-white">
          <Ambulance className="h-6 w-6" />
        </span>
      )}
      {showText && (
        <span className="leading-tight">
          <span className="block font-heading text-lg font-extrabold italic tracking-tight text-navy">
            SERVICEASY
          </span>
          <span className="block text-[10px] font-medium tracking-wide text-emergency">
            AMBULANCE SUPPORT
          </span>
        </span>
      )}
    </Link>
  );
}
