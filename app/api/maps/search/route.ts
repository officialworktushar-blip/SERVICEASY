import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/lib/env';
import { consumeRateLimit, clientIp } from '@/lib/rate-limit';

type NominatimItem = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  category?: string;
};

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get('q')?.trim() || '';
  if (query.length < 3) return NextResponse.json([]);

  const limit = Math.min(6, Math.max(1, Number(request.nextUrl.searchParams.get('limit') || 6)));
  const rate = await consumeRateLimit(`maps:${clientIp(request)}`, 30, 60);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many searches. Please wait a moment.' }, { status: 429 });
  }

  const env = serverEnv();
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    limit: String(limit)
  });

  try {
    const response = await fetch(`${env.NOMINATIM_BASE_URL}/search?${params.toString()}`, {
      headers: {
        'User-Agent': env.NOMINATIM_USER_AGENT,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Geocoder unavailable');
    const data = (await response.json()) as NominatimItem[];
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Address search is temporarily unavailable.' }, { status: 503 });
  }
}
