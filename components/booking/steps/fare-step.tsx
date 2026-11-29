'use client';

import Link from 'next/link';
import { CheckCircle2, CircleDollarSign, Loader2, MapPin, Route } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import type { BookingQuoteView } from '../types';
import { StepActions } from '../step-actions';

export function FareStep({
  quote,
  loading,
  error,
  trackingToken,
  onBack,
  onSubmit
}: {
  quote: BookingQuoteView | null;
  loading: boolean;
  error: string | null;
  trackingToken: string | null;
  onBack: () => void;
  onSubmit: () => void;
}) {
  if (trackingToken) {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <CardTitle>Booking created</CardTitle>
          <CardDescription>Your booking is reserved and awaiting payment confirmation.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">Tracking token</p>
          <p className="break-all rounded-md bg-surface p-3 font-mono text-xs">{trackingToken}</p>
          <Button asChild variant="emergency">
            <Link href={`/track/${trackingToken}`}>View booking status</Link>
          </Button>
          <p className="text-xs text-navy-400">Payment checkout will be enabled in the next step of setup.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CircleDollarSign className="h-5 w-5 text-emergency" /> Fare summary
        </CardTitle>
        <CardDescription>Final distance is checked again when the responder arrives.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-navy-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Calculating fare…
          </div>
        )}
        {error && (
          <Alert variant="emergency">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {quote && (
          <>
            <div className="space-y-3 rounded-lg border border-navy-100 p-4 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
                <div>
                  <p className="font-semibold">Pickup</p>
                  <p className="text-xs text-navy-400">{quote.pickupText}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Route className="mt-0.5 h-4 w-4 shrink-0 text-emergency" />
                <div>
                  <p className="font-semibold">Destination</p>
                  <p className="text-xs text-navy-400">{quote.destinationText}</p>
                </div>
              </div>
            </div>

            <dl className="space-y-2 rounded-lg bg-surface p-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-navy-500">Estimated distance</dt>
                <dd className="font-semibold">{quote.distanceKm} km</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-500">Base fare</dt>
                <dd className="font-semibold">{formatCurrency(quote.basePrice)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-500">Distance charge</dt>
                <dd className="font-semibold">{formatCurrency(quote.distanceCharge)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-500">Estimated trip fare</dt>
                <dd className="font-semibold">{formatCurrency(quote.estimatedFare)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-navy-100 pt-2">
                <dt className="text-navy-500">Booking fee</dt>
                <dd className="font-semibold">{formatCurrency(quote.bookingFee)}</dd>
              </div>
              <div className="flex justify-between gap-4 pt-1 text-base">
                <dt className="font-bold">Estimated total</dt>
                <dd className="font-bold text-emergency">{formatCurrency(quote.totalEstimate)}</dd>
              </div>
            </dl>

            <div className="rounded-lg border border-emergency-200 bg-emergency-50 p-4 text-sm">
              <p className="font-semibold">What you pay when</p>
              <p className="mt-1 text-xs text-navy-600">
                You pay the {formatCurrency(quote.bookingFee)} booking fee now to reserve dispatch. The estimated trip fare of{' '}
                {formatCurrency(quote.estimatedFare)} is settled directly after pickup based on the final route.
              </p>
              <Badge variant="emergency" className="mt-2">
                No hidden charges
              </Badge>
            </div>

            <StepActions onBack={onBack} onNext={onSubmit} nextLabel="Create booking" />
          </>
        )}
      </CardContent>
    </Card>
  );
}
