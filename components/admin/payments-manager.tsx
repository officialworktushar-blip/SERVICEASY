'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Download, RotateCcw, Search } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/shared/state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { formatCurrency, formatDateTime, titleCase } from '@/lib/utils';

export type AdminPaymentRow = {
  id: string;
  bookingId: string;
  customerName: string;
  customerPhone: string;
  orderId: string;
  razorpayPaymentId: string | null;
  amount: number;
  currency: string;
  status: string;
  refunded: number;
  createdAt: string;
};

export type PaymentSummary = {
  gross: number;
  refunded: number;
  net: number;
  paidCount: number;
  refundedCount: number;
  failedCount: number;
  totalCount: number;
};

const responseSchema = z.object({
  ok: z.boolean().optional(),
  error: z.string().optional(),
  status: z.string().optional(),
  auditWarning: z.boolean().optional()
});

export function PaymentsManager({
  payments,
  summary
}: {
  payments: AdminPaymentRow[];
  summary: PaymentSummary;
}) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<AdminPaymentRow | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [refundKey, setRefundKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return payments.filter((payment) => {
      if (status && payment.status !== status) return false;
      if (!needle) return true;
      return [
        payment.customerName,
        payment.customerPhone,
        payment.orderId,
        payment.razorpayPaymentId || '',
        payment.bookingId
      ].join(' ').toLowerCase().includes(needle);
    });
  }, [payments, search, status]);

  async function exportPayments() {
    setExporting(true);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/payments/export');
      if (!response.ok) {
        setMessage({ tone: 'error', text: 'Could not export payments.' });
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `serviceasy-payments-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage({
        tone: response.headers.get('x-audit-warning') === '1' ? 'error' : 'success',
        text: response.headers.get('x-audit-warning') === '1'
          ? 'CSV downloaded. Audit logging failed; ask an administrator to review this action.'
          : 'CSV downloaded.'
      });
    } catch {
      setMessage({ tone: 'error', text: 'The server could not be reached.' });
    } finally {
      setExporting(false);
    }
  }

  async function issueRefund() {
    if (!selected) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/bookings/${selected.bookingId}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId: selected.razorpayPaymentId,
          amount: Number(amount),
          reason,
          idempotencyKey: refundKey
        })
      });
      const payload = responseSchema.safeParse(await response.json().catch(() => ({})));
      if (!response.ok || !payload.success || payload.data.ok !== true) {
        setMessage({
          tone: 'error',
          text: payload.success ? payload.data.error || 'Could not issue the refund.' : 'Could not issue the refund.'
        });
        return;
      }
      setMessage({
        tone: payload.data.auditWarning ? 'error' : 'success',
        text: payload.data.auditWarning
          ? 'Refund request submitted. Audit logging failed; ask an administrator to review this action.'
          : 'Refund request submitted.'
      });
      setSelected(null);
      setAmount('');
      setReason('');
      setRefundKey('');
      router.refresh();
    } catch {
      setMessage({ tone: 'error', text: 'The server could not be reached.' });
    } finally {
      setBusy(false);
    }
  }

  const statuses = [...new Set(payments.map((payment) => payment.status))];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description="Reconcile Razorpay receipts, issue refunds and export settlement data."
        action={
          <Button type="button" variant="outline" disabled={exporting} onClick={() => void exportPayments()}>
            <Download className="h-4 w-4" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Gross collected</p>
            <p className="mt-2 text-2xl font-bold">{formatCurrency(summary.gross)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Refunded</p>
            <p className="mt-2 text-2xl font-bold text-emergency">{formatCurrency(summary.refunded)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Net received</p>
            <p className="mt-2 text-2xl font-bold text-emerald-600">{formatCurrency(summary.net)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Transactions</p>
            <p className="mt-2 text-2xl font-bold">{summary.totalCount}</p>
            <p className="mt-1 text-xs text-navy-400">
              {summary.paidCount} paid · {summary.refundedCount} refunded · {summary.failedCount} failed
            </p>
          </CardContent>
        </Card>
      </div>

      {message && (
        <Alert variant={message.tone === 'success' ? 'success' : 'emergency'}>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Transactions</CardTitle>
          <CardDescription>Search by customer, order, payment ID or booking ID.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-navy-400" />
              <Input
                className="pl-9"
                placeholder="Search payments"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <select
              aria-label="Payment status"
              className="h-10 rounded-md border border-navy-200 bg-white px-3 text-sm"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {statuses.map((item) => (
                <option key={item} value={item}>{titleCase(item)}</option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <p className="text-sm text-navy-400">No payments match these filters.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Payment ID</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Refunded</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((payment) => {
                  const remaining = Math.max(0, payment.amount - payment.refunded);
                  return (
                    <TableRow key={payment.id}>
                      <TableCell>
                        <Link className="font-semibold hover:underline" href={`/admin/bookings/${payment.bookingId}`}>
                          {payment.customerName}
                        </Link>
                        <p className="text-xs text-navy-400">{payment.customerPhone}</p>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {payment.razorpayPaymentId || payment.orderId}
                      </TableCell>
                      <TableCell>{formatCurrency(payment.amount)}</TableCell>
                      <TableCell>{formatCurrency(payment.refunded)}</TableCell>
                      <TableCell><Badge variant="secondary">{titleCase(payment.status)}</Badge></TableCell>
                      <TableCell className="text-xs text-navy-400">{formatDateTime(payment.createdAt)}</TableCell>
                      <TableCell>
                        <Dialog
                          open={selected?.id === payment.id}
                          onOpenChange={(open) => {
                            if (!open) {
                              setSelected(null);
                              setAmount('');
                              setReason('');
                              setRefundKey('');
                            }
                          }}
                        >
                          <DialogTrigger asChild>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!payment.razorpayPaymentId || remaining <= 0}
                              onClick={() => {
                                setSelected(payment);
                                setAmount(remaining.toFixed(2));
                                setReason('');
                                setRefundKey(crypto.randomUUID());
                              }}
                            >
                              <RotateCcw className="h-4 w-4" />
                              Refund
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Refund payment</DialogTitle>
                              <DialogDescription>
                                Refund up to {formatCurrency(remaining)} for {payment.customerName}.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4">
                              <div className="space-y-2">
                                <Label htmlFor={`amount-${payment.id}`}>Amount in INR</Label>
                                <Input
                                  id={`amount-${payment.id}`}
                                  type="number"
                                  min="1"
                                  max={remaining}
                                  step="0.01"
                                  value={amount}
                                  onChange={(event) => setAmount(event.target.value)}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor={`reason-${payment.id}`}>Reason</Label>
                                <Textarea
                                  id={`reason-${payment.id}`}
                                  value={reason}
                                  onChange={(event) => setReason(event.target.value)}
                                  placeholder="Why is this payment being refunded?"
                                />
                              </div>
                            </div>
                            <DialogFooter>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                  setSelected(null);
                                  setAmount('');
                                  setReason('');
                                  setRefundKey('');
                                }}
                              >
                                Close
                              </Button>
                              <Button
                                type="button"
                                variant="emergency"
                                disabled={
                                  busy ||
                                  !refundKey ||
                                  reason.trim().length < 3 ||
                                  Number(amount) <= 0 ||
                                  Number(amount) > remaining
                                }
                                onClick={() => void issueRefund()}
                              >
                                {busy ? 'Processing…' : 'Issue refund'}
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
