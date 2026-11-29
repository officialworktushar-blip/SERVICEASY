import { NextResponse, type NextRequest } from 'next/server';
import { clientIp, consumeRateLimit } from '@/lib/rate-limit';
import {
  geocodeReverseSchema,
  geocodeSearchSchema,
  zodMessage
} from '@/lib/validation';
import {
  isNominatimItem,
  parseNominatimItems,
  sanitizeNominatimItem
} from '@/src/lib/maps/osm';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const isReverse = params.has('lat') || params.has('lng');

  const rate = await consumeRateLimit(
    `geocode:${isReverse ? 'reverse' : 'search'}:${clientIp(request)}`,
    30,
    60
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many location requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const baseUrl = process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org';
  const headers = {
    'User-Agent': process.env.NOMINATIM_USER_AGENT || 'SERVICEASY/1.0',
    Referer: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
    Accept: 'application/json'
  };

  try {
    if (isReverse) {
      const parsed = geocodeReverseSchema.safeParse({
        lat: params.get('lat') ?? undefined,
        lng: params.get('lng') ?? undefined
      });
      if (!parsed.success) {
        return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
      }

      const query = new URLSearchParams({
        lat: String(parsed.data.lat),
        lon: String(parsed.data.lng),
        format: 'jsonv2',
        addressdetails: '1',
        zoom: '18'
      });
      const response = await fetch(`${baseUrl}/reverse?${query.toString()}`, {
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error('Geocoder unavailable');
      const data: unknown = await response.json();
      return NextResponse.json(isNominatimItem(data) ? sanitizeNominatimItem(data) : {});
    }

    const parsed = geocodeSearchSchema.safeParse({
      q: params.get('q') ?? '',
      limit: params.get('limit') ?? undefined
    });
    if (!parsed.success) {
      return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
    }

    const query = new URLSearchParams({
      q: parsed.data.q,
      format: 'jsonv2',
      addressdetails: '1',
      limit: String(parsed.data.limit)
    });
    const response = await fetch(`${baseUrl}/search?${query.toString()}`, {
      headers,
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Geocoder unavailable');
    const data: unknown = await response.json();
    return NextResponse.json(parseNominatimItems(data));
  } catch {
    return NextResponse.json(
      { error: 'Location search is temporarily unavailable.' },
      { status: 503 }
    );
  }
}
