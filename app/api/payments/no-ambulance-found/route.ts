import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { noAmbulanceRefundSchema, zodMessage } from '@/lib/validation';
import { refundNoAmbulanceFound } from '@/src/lib/payments/refund';
import { safeEqual } from '@/src/lib/payments/signature';

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  const cronSecret = process.env.CRON_SECRET ?? '';

  let authorized = Boolean(cronSecret && token && safeEqual(token, cronSecret));
  if (!authorized) {
    const context = await getCurrentUser();
    authorized = context?.profile.role === 'admin';
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = noAmbulanceRefundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const result = await refundNoAmbulanceFound(parsed.data);
  if (!result.ok) {
    const statusCode =
      result.status === 'invalid'
        ? 400
        : result.status === 'invalid_state' || result.status === 'amount_too_high'
          ? 409
          : result.status === 'payment_not_found'
            ? 404
            : 502;

    if (statusCode >= 500) {
      console.error('[payments] no-ambulance refund failed', { status: result.status });
    }

    return NextResponse.json(
      { error: result.message || 'Could not process the refund.', status: result.status },
      { status: statusCode }
    );
  }

  return NextResponse.json({
    ok: true,
    refundId: result.refundId,
    status: result.status
  });
}
