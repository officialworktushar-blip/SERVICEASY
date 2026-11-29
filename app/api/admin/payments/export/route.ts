import { NextResponse, type NextRequest } from 'next/server';
import { requireAdminApi } from '@/lib/admin-api';
import { logAdminAction } from '@/lib/audit';
import { createClient } from '@/lib/supabase/server';
import { adminPaymentExportQuerySchema, zodMessage } from '@/lib/validation';
import { rateLimit } from '@/src/lib/rateLimit';

function csvCell(value: unknown) {
  const raw = value == null ? '' : String(value);
  const normalized = raw.normalize('NFKC');
  const text = /^[\uFEFF\s\x00-\x1f=+\-@`]/u.test(normalized) ? `'${raw}` : raw;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const rate = await rateLimit(`admin:payment-export:${auth.context.user.id}`, 5, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many export requests. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  const parsed = adminPaymentExportQuerySchema.safeParse({
    from: request.nextUrl.searchParams.get('from') ?? undefined,
    to: request.nextUrl.searchParams.get('to') ?? undefined,
    limit: request.nextUrl.searchParams.get('limit') ?? undefined
  });
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const { from, to, limit } = parsed.data;
  const supabase = createClient();
  let paymentsQuery = supabase
    .from('payments')
    .select('id, booking_id, razorpay_order_id, razorpay_payment_id, amount, currency, status, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (from) paymentsQuery = paymentsQuery.gte('created_at', `${from}T00:00:00.000Z`);
  if (to) paymentsQuery = paymentsQuery.lte('created_at', `${to}T23:59:59.999Z`);

  const paymentsResult = await paymentsQuery;
  if (paymentsResult.error) {
    console.error('[admin] payment export failed', { step: 'payments' });
    return NextResponse.json({ error: 'Could not build the payment export.' }, { status: 502 });
  }

  const payments = paymentsResult.data ?? [];
  const paymentIds = payments.map((row) => row.id);
  const bookingIds = [...new Set(payments.map((row) => row.booking_id))];

  const [bookingsResult, refundsResult] = await Promise.all([
    bookingIds.length
      ? supabase.from('bookings').select('id, customer_name, customer_phone').in('id', bookingIds)
      : Promise.resolve({ data: [], error: null }),
    paymentIds.length
      ? supabase.from('refunds').select('payment_id, amount, status').in('payment_id', paymentIds)
      : Promise.resolve({ data: [], error: null })
  ]);

  if (bookingsResult.error || refundsResult.error) {
    console.error('[admin] payment export failed', { step: 'related' });
    return NextResponse.json({ error: 'Could not build the payment export.' }, { status: 502 });
  }

  const bookings = new Map(
    (bookingsResult.data ?? []).map((row) => [row.id, { name: row.customer_name, phone: row.customer_phone }])
  );
  const refunds = new Map<string, number>();
  for (const refund of refundsResult.data ?? []) {
    if (refund.status === 'failed') continue;
    refunds.set(refund.payment_id, (refunds.get(refund.payment_id) ?? 0) + Number(refund.amount || 0));
  }

  const lines = [
    [
      'payment_id',
      'booking_id',
      'customer_name',
      'customer_phone',
      'razorpay_order_id',
      'razorpay_payment_id',
      'amount_inr',
      'refunded_inr',
      'currency',
      'status',
      'created_at'
    ].map(csvCell).join(',')
  ];

  for (const payment of payments) {
    const customer = bookings.get(payment.booking_id);
    lines.push(
      [
        payment.id,
        payment.booking_id,
        customer?.name ?? '',
        customer?.phone ?? '',
        payment.razorpay_order_id,
        payment.razorpay_payment_id ?? '',
        payment.amount,
        refunds.get(payment.id) ?? 0,
        payment.currency,
        payment.status,
        payment.created_at
      ].map(csvCell).join(',')
    );
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: auth.context.user.id,
      action: 'export',
      entityType: 'payment',
      changes: { rows: payments.length, from: from ?? null, to: to ?? null, limit }
    });
  } catch {
    auditWarning = true;
    console.error('[admin] payment export audit failed');
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="serviceasy-payments-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
      'Pragma': 'no-cache',
      'X-Audit-Warning': auditWarning ? '1' : '0'
    }
  });
}
