'use client';

import Image from 'next/image';
import Link from 'next/link';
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
  return (
    <Link href={href} className={cn('flex items-center gap-2.5', className)} aria-label="SERVICEASY home">
      <Image
        src="/logo.webp"
        alt=""
        aria-hidden="true"
        width={44}
        height={44}
        unoptimized
        className={cn('h-11 w-11 object-contain', imageClassName)}
      />
      {showText && (
        <span className="leading-tight rounded-lg bg-navy-900 px-2.5 py-1">
          <span className="block font-heading text-lg font-extrabold italic tracking-tight text-white">
            SERVICE<span className="text-[#fb0000]">ASY</span>
          </span>
          <span className="block text-[10px] font-medium tracking-wide text-emergency">
            AMBULANCE SUPPORT
          </span>
        </span>
      )}
    </Link>
  );
}
