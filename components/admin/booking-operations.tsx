'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Ban, CreditCard, RefreshCw, UserCheck } from 'lucide-react';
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
import { formatCurrency, titleCase } from '@/lib/utils';

export type BookingResponderOption = {
  id: string;
  name: string | null;
  vehicleNumber: string;
  status: string;
};

export type BookingRequestRow = {
  id: string;
  responderName: string | null;
  status: string;
  distanceKm: number;
  sentAt: string;
  respondedAt: string | null;
};

export type BookingOperationsProps = {
  bookingId: string;
  status: string;
  categoryName: string;
  candidates: BookingResponderOption[];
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

export function BookingOperations({ bookingId, status, categoryName, candidates, payment }: BookingOperationsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [assignmentMode, setAssignmentMode] = useState<'assign' | 'reassign'>('assign');
  const [responderId, setResponderId] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundKey, setRefundKey] = useState('');

  const remaining = payment ? Math.max(0, payment.amount - payment.refunded) : 0;
  const canAssign = status === 'searching';
  const canReassign = ['accepted', 'on_the_way', 'arrived'].includes(status);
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
      setAssignmentOpen(false);
      setCancelOpen(false);
      setRefundOpen(false);
      setResponderId('');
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

  function openAssignment(mode: 'assign' | 'reassign') {
    setAssignmentMode(mode);
    setResponderId('');
    setAssignmentOpen(true);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Operations</CardTitle>
        <CardDescription>Manual assignment, cancellation and refunds are audit logged.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {message && (
          <Alert variant={message.tone === 'success' ? 'success' : 'emergency'}>
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          <Dialog open={assignmentOpen} onOpenChange={setAssignmentOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canAssign && !canReassign}
                onClick={() => openAssignment(canAssign ? 'assign' : 'reassign')}
              >
                <UserCheck className="h-4 w-4" />
                {canAssign ? 'Assign responder' : canReassign ? 'Reassign responder' : 'Assignment unavailable'}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{assignmentMode === 'assign' ? 'Assign responder' : 'Reassign responder'}</DialogTitle>
                <DialogDescription>
                  Available approved {categoryName} responders can take this booking.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="responder">Responder</Label>
                <select
                  id="responder"
                  className="h-10 w-full rounded-md border border-navy-200 bg-white px-3 text-sm"
                  value={responderId}
                  onChange={(event) => setResponderId(event.target.value)}
                >
                  <option value="">Select a responder</option>
                  {candidates.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name || 'Unnamed'} · {option.vehicleNumber} · {titleCase(option.status)}
                    </option>
                  ))}
                </select>
              </div>
              {candidates.length === 0 && (
                <p className="text-sm text-navy-400">No approved responder is currently available in this category.</p>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setAssignmentOpen(false)}>Cancel</Button>
                <Button
                  type="button"
                  disabled={!responderId || candidates.length === 0 || busy !== null}
                  onClick={() =>
                    void submit(
                      `/api/admin/bookings/${bookingId}/assign`,
                      { responderId, mode: assignmentMode },
                      'assignment',
                      assignmentMode === 'assign' ? 'Responder assigned.' : 'Responder reassigned.'
                    )
                  }
                >
                  {busy === 'assignment' ? 'Saving…' : 'Confirm'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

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
                <DialogDescription>The responder is released and pending dispatch requests are cancelled.</DialogDescription>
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

        {status === 'searching' && candidates.length === 0 && (
          <Badge variant="warning">No available {categoryName} responder right now</Badge>
        )}
        {payment && remaining === 0 && <Badge variant="success">Fully refunded</Badge>}

        {busy === 'assignment' && <RefreshCw className="h-4 w-4 animate-spin text-navy-400" />}
      </CardContent>
    </Card>
  );
}
