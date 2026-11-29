import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildBookingQuote } from '@/src/lib/booking-quote';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';
import { quoteSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

const quoteRequestSchema = quoteSchema.extend({
  pickupText: z.string().trim().min(5).max(300).optional(),
  destinationText: z.string().trim().min(2).max(300).optional()
});

export async function POST(request: Request) {
  const rate = await rateLimit(`quote:${clientIp(request)}`, 40, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many quote requests. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = quoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) },
      { status: 400 }
    );
  }

  const result = await buildBookingQuote(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, quote: result.quote });
}
