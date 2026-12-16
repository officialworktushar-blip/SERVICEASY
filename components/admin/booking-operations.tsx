'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Ban, CreditCard } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { formatCurrency } from '@/lib/utils';

export type BookingRequestRow = {
  id: string;
  vendorName: string | null;
  ambulanceLabel: string | null;
  status: string;
  distanceKm: number;
  sentAt: string;
  respondedAt: string | null;
};

export type BookingOperationsProps = {
  bookingId: string;
  status: string;
  payment: {
    razorpayPaymentId: string;
    amount: number;
    refunded: number;
  } | null;
};

const responseSchema = z.object({
  ok: z.boolean().optional(),
  error: z.string().optional(),
  status: z.string().optional(),
  message: z.string().optional(),
  auditWarning: z.boolean().optional()
});

export function BookingOperations({ bookingId, status, payment }: BookingOperationsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundKey, setRefundKey] = useState('');

  const remaining = payment ? Math.max(0, payment.amount - payment.refunded) : 0;
  const canCancel = ['pending_payment', 'searching', 'accepted', 'on_the_way', 'arrived', 'picked_up'].includes(status);
  const canRefund = Boolean(payment?.razorpayPaymentId && remaining > 0);

  async function submit(url: string, body: unknown, key: string, successText: string) {
    setBusy(key);
    setMessage(null);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const payload = responseSchema.safeParse(await response.json().catch(() => ({})));
      if (!response.ok || !payload.success || payload.data.ok !== true) {
        setMessage({
          tone: 'error',
          text: payload.success ? payload.data.error || 'The operation could not be completed.' : 'The operation could not be completed.'
        });
        return false;
      }
      setMessage({
        tone: payload.data.auditWarning ? 'error' : 'success',
        text: payload.data.auditWarning
          ? `${successText} Audit logging failed; ask an administrator to review this action.`
          : successText
      });
      setCancelOpen(false);
      setRefundOpen(false);
      setCancelReason('');
      setRefundAmount('');
      setRefundReason('');
      setRefundKey('');
      router.refresh();
      return true;
    } catch {
      setMessage({ tone: 'error', text: 'The server could not be reached.' });
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Operations</CardTitle>
        <CardDescription>Cancellation and refunds are audit logged.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {message && (
          <Alert variant={message.tone === 'success' ? 'success' : 'emergency'}>
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" size="sm" disabled={!canCancel} onClick={() => setCancelOpen(true)}>
                <Ban className="h-4 w-4" />
                Cancel booking
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cancel this booking</DialogTitle>
                <DialogDescription>The assigned ambulance is released and pending dispatch requests are cancelled.</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="cancel-reason">Reason</Label>
                <Textarea
                  id="cancel-reason"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder="Why is this booking being cancelled?"
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setCancelOpen(false)}>Keep booking</Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={cancelReason.trim().length < 3 || busy !== null}
                  onClick={() =>
                    void submit(
                      `/api/admin/bookings/${bookingId}/cancel`,
                      { reason: cancelReason },
                      'cancel',
                      'Booking cancelled.'
                    )
                  }
                >
                  {busy === 'cancel' ? 'Cancelling…' : 'Cancel booking'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="emergency"
                size="sm"
                disabled={!canRefund}
                onClick={() => {
                  setRefundAmount(remaining.toFixed(2));
                  setRefundKey(crypto.randomUUID());
                  setRefundOpen(true);
                }}
              >
                <CreditCard className="h-4 w-4" />
                Refund {payment ? formatCurrency(remaining) : ''}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Issue refund</DialogTitle>
                <DialogDescription>
                  Up to {formatCurrency(remaining)} can be refunded through Razorpay.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="refund-amount">Amount in INR</Label>
                  <Input
                    id="refund-amount"
                    type="number"
                    min="1"
                    max={remaining}
                    step="0.01"
                    value={refundAmount}
                    onChange={(event) => setRefundAmount(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="refund-reason">Reason</Label>
                  <Textarea
                    id="refund-reason"
                    value={refundReason}
                    onChange={(event) => setRefundReason(event.target.value)}
                    placeholder="Reason shown in the refund notes"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setRefundOpen(false)}>Close</Button>
                <Button
                  type="button"
                  variant="emergency"
                  disabled={
                    !payment ||
                    !refundKey ||
                    refundReason.trim().length < 3 ||
                    Number(refundAmount) <= 0 ||
                    Number(refundAmount) > remaining ||
                    busy !== null
                  }
                  onClick={() =>
                    void submit(
                      `/api/admin/bookings/${bookingId}/refund`,
                      {
                        paymentId: payment?.razorpayPaymentId,
                        amount: Number(refundAmount),
                        reason: refundReason,
                        idempotencyKey: refundKey
                      },
                      'refund',
                      'Refund request submitted.'
                    )
                  }
                >
                  {busy === 'refund' ? 'Processing…' : 'Issue refund'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {payment && remaining === 0 && <Badge variant="success">Fully refunded</Badge>}
      </CardContent>
    </Card>
  );
}
