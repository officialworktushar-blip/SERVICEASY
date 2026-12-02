'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Ambulance } from 'lucide-react';

type AmbulanceImageProps = { slug: string; name: string };

export function AmbulanceImage({ slug, name }: AmbulanceImageProps) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-navy-900 via-navy to-navy-700 p-6 text-white">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-white/10 ring-1 ring-white/20">
          <Ambulance className="h-7 w-7 text-emergency-200" aria-hidden="true" />
        </span>
        <span className="text-center text-sm font-semibold">{name}</span>
      </div>
    );
  }
  return (
    <Image
      src={`/images/ambulances/${slug}.webp`}
      alt={`${name} ambulance`}
      fill
      className="object-cover"
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
      onError={() => setFailed(true)}
    />
  );
}
