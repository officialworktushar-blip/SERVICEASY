import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-api';
import { noAmbulanceRefundSchema, zodMessage } from '@/lib/validation';
import { refundNoAmbulanceFound } from '@/src/lib/payments/refund';
import { safeEqual } from '@/src/lib/payments/signature';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  const cronSecret = process.env.CRON_SECRET ?? '';

  const cronAuthorized = Boolean(cronSecret && token && safeEqual(token, cronSecret));
  const adminAuth = cronAuthorized ? null : await requireAdminApi();

  if (!cronAuthorized && !adminAuth?.ok) {
    return adminAuth?.response ?? NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const rate = await rateLimit(`payments:no-ambulance:${clientIp(request)}`, 10, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many refund attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const adminContext = adminAuth && adminAuth.ok ? adminAuth.context : null;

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

  const result = await refundNoAmbulanceFound(parsed.data, {
    actor: adminContext ? 'admin' : 'cron',
    adminId: adminContext?.user.id ?? null
  });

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
