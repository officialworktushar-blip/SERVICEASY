import { PaymentsManager, type AdminPaymentRow, type PaymentSummary } from '@/components/admin/payments-manager';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Payments' };
export const dynamic = 'force-dynamic';

export default async function AdminPaymentsPage() {
  await requireAdmin();
  const supabase = createClient();

  const [paymentsResult, bookingsResult, refundsResult] = await Promise.all([
    supabase
      .from('payments')
      .select('id, booking_id, razorpay_order_id, razorpay_payment_id, amount, currency, status, created_at')
      .order('created_at', { ascending: false }),
    supabase.from('bookings').select('id, customer_name, customer_phone').order('created_at', { ascending: false }),
    supabase.from('refunds').select('payment_id, amount, status')
  ]);

  const bookings = new Map(
    (bookingsResult.data ?? []).map((row) => [row.id, { name: row.customer_name, phone: row.customer_phone }])
  );
  const refundsByPayment = new Map<string, number>();
  for (const refund of refundsResult.data ?? []) {
    if (refund.status === 'failed') continue;
    refundsByPayment.set(refund.payment_id, (refundsByPayment.get(refund.payment_id) ?? 0) + Number(refund.amount || 0));
  }

  const payments: AdminPaymentRow[] = (paymentsResult.data ?? []).map((payment) => {
    const customer = bookings.get(payment.booking_id);
    return {
      id: payment.id,
      bookingId: payment.booking_id,
      customerName: customer?.name || 'Unknown customer',
      customerPhone: customer?.phone || '',
      orderId: payment.razorpay_order_id,
      razorpayPaymentId: payment.razorpay_payment_id,
      amount: Number(payment.amount || 0),
      currency: payment.currency,
      status: payment.status,
      refunded: refundsByPayment.get(payment.id) ?? 0,
      createdAt: payment.created_at
    };
  });

  const gross = payments
    .filter((payment) => ['paid', 'partially_refunded', 'refunded'].includes(payment.status))
    .reduce((sum, payment) => sum + payment.amount, 0);
  const refunded = [...refundsByPayment.values()].reduce((sum, amount) => sum + amount, 0);
  const summary: PaymentSummary = {
    gross,
    refunded,
    net: gross - refunded,
    paidCount: payments.filter((payment) => payment.status === 'paid').length,
    refundedCount: payments.filter((payment) => payment.status === 'refunded').length,
    failedCount: payments.filter((payment) => payment.status === 'failed').length,
    totalCount: payments.length
  };

  return <PaymentsManager payments={payments} summary={summary} />;
}
