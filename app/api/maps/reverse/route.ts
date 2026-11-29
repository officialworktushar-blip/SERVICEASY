import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/lib/env';
import { consumeRateLimit, clientIp } from '@/lib/rate-limit';
import { isNominatimItem, sanitizeNominatimItem } from '@/src/lib/maps/osm';

export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get('lat'));
  const lng = Number(request.nextUrl.searchParams.get('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ error: 'Invalid coordinates' }, { status: 400 });
  }

  const rate = await consumeRateLimit(`maps:reverse:${clientIp(request)}`, 30, 60);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
  }

  const env = serverEnv();
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: 'jsonv2',
    zoom: '18',
    addressdetails: '1'
  });

  try {
    const response = await fetch(`${env.NOMINATIM_BASE_URL}/reverse?${params.toString()}`, {
      headers: {
        'User-Agent': env.NOMINATIM_USER_AGENT,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Geocoder unavailable');
    const data: unknown = await response.json();
    return NextResponse.json(isNominatimItem(data) ? sanitizeNominatimItem(data) : {});
  } catch {
    return NextResponse.json({ error: 'Address lookup is temporarily unavailable.' }, { status: 503 });
  }
}
