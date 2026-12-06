'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader, StepIndicator } from '@/components/shared/state';
import { bookingCreateSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import {
  bookingQuoteViewSchema,
  emptyBookingDraft,
  savedBookingDraftSchema,
  type BookingCategory,
  type BookingDraft,
  type NearbyHospital
} from './types';
import { CallFallback } from './call-fallback';
import { CategoryStep } from './steps/category-step';
import { ContactStep } from './steps/contact-step';
import { FareStep } from './steps/fare-step';
import { HospitalStep } from './steps/hospital-step';
import { PaymentStep } from './payment-step';
import { PickupStep } from './steps/pickup-step';

const storageKey = 'serviceasy-booking-draft-v1';
const quoteResponseSchema = z.object({
  error: z.string().optional(),
  quote: bookingQuoteViewSchema.optional()
});
const bookingCreateResponseSchema = z.object({
  error: z.string().optional(),
  bookingId: z.string().optional(),
  trackingToken: z.string().optional(),
  quote: bookingQuoteViewSchema.optional()
});

function restoreDraft(): BookingDraft {
  const base = emptyBookingDraft;
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return base;
    const rawValue: unknown = JSON.parse(raw);
    const parsed = savedBookingDraftSchema.safeParse(rawValue);
    if (!parsed.success) return base;
    const saved = parsed.data;
    const step = Number(saved.currentStep);
    return {
      ...base,
      currentStep: Number.isFinite(step) ? Math.min(5, Math.max(1, Math.round(step))) : 1,
      categoryId: saved.categoryId ?? base.categoryId,
      hospitalId: saved.hospitalId ?? base.hospitalId,
      hospitalName: saved.hospitalName ?? base.hospitalName,
      pickup: {
        lat: saved.pickup?.lat ?? base.pickup.lat,
        lng: saved.pickup?.lng ?? base.pickup.lng,
        address: saved.pickup?.address ?? base.pickup.address
      },
      enquiry: {
        name: saved.enquiry?.name ?? base.enquiry.name,
        phone: saved.enquiry?.phone ?? base.enquiry.phone,
        details: saved.enquiry?.details ?? base.enquiry.details
      },
      manualDestination: {
        lat: saved.manualDestination?.lat ?? base.manualDestination.lat,
        lng: saved.manualDestination?.lng ?? base.manualDestination.lng,
        address: saved.manualDestination?.address ?? base.manualDestination.address
      },
      contact: {
        customerName: saved.contact?.customerName ?? base.contact.customerName,
        customerPhone: saved.contact?.customerPhone ?? base.contact.customerPhone,
        relationship: saved.contact?.relationship ?? base.contact.relationship,
        conditionNote: saved.contact?.conditionNote ?? base.contact.conditionNote
      },
      quote: saved.quote
        ? { ...saved.quote, pickupText: saved.quote.pickupText || 'Pinned pickup location' }
        : null,
      bookingId: saved.bookingId ?? null,
      trackingToken: saved.trackingToken ?? null
    };
  } catch {
    return base;
  }
}

export function BookingWizard({
  categories,
  supportPhone,
  razorpayKeyId,
  resume,
  initialCategoryId,
  initialHospital
}: {
  categories: BookingCategory[];
  supportPhone: string;
  razorpayKeyId: string;
  resume?: { token: string; amountInr: number; customerName: string } | null;
  initialCategoryId?: string | null;
  initialHospital?: { id: string; name: string } | null;
}) {
  const [draft, setDraft] = useState<BookingDraft>(emptyBookingDraft);
  const [hydrated, setHydrated] = useState(false);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [bookingPending, startBooking] = useTransition();
  const pickupAddress = draft.pickup.address;

  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const restored = restoreDraft();
    const seeded = initialHospital
      ? { ...restored, hospitalId: initialHospital.id, hospitalName: initialHospital.name }
      : restored;
    if (resume) {
      setDraft({ ...seeded, currentStep: 5, trackingToken: resume.token });
    } else if (initialCategoryId && !seeded.categoryId) {
      const byId = categories.find((c) => c.id === initialCategoryId);
      const bySlug = categories.find((c) => c.slug === initialCategoryId);
      const resolved = byId?.id ?? bySlug?.id ?? null;
      setDraft({ ...seeded, categoryId: resolved ?? seeded.categoryId });
    } else {
      setDraft(seeded);
    }
    setHydrated(true);
  }, [categories, initialCategoryId, initialHospital, resume]);

  useEffect(() => {
    if (!hydrated) return;
    window.sessionStorage.setItem(storageKey, JSON.stringify(draft));
  }, [draft, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [draft.currentStep, hydrated]);

  useEffect(() => {
    if (!hydrated || draft.currentStep !== 5 || draft.trackingToken) return;
    if (draft.pickup.lat === null || draft.pickup.lng === null || !draft.categoryId) return;

    let active = true;
    setQuoteLoading(true);
    setQuoteError(null);

    const body = {
      categoryId: draft.categoryId,
      pickupLat: draft.pickup.lat,
      pickupLng: draft.pickup.lng,
      pickupText: pickupAddress,
      hospitalId: draft.hospitalId,
      destinationLat: draft.hospitalId ? null : draft.manualDestination.lat,
      destinationLng: draft.hospitalId ? null : draft.manualDestination.lng,
      destinationText: draft.hospitalId ? draft.hospitalName || 'Selected hospital' : draft.manualDestination.address
    };

    void fetch('/api/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
      .then(async (response) => {
        const payload: unknown = await response.json();
        const result = quoteResponseSchema.safeParse(payload);
        if (!active) return;
        if (!response.ok || !result.success || !result.data.quote) {
          setQuoteError(result.success ? result.data.error || 'Could not calculate the fare.' : 'Could not calculate the fare.');
          return;
        }
        setDraft((current) => ({ ...current, quote: result.data.quote ?? null }));
      })
      .catch(() => {
        if (active) setQuoteError('Fare service is unavailable. Please try again.');
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    draft.categoryId,
    draft.currentStep,
    draft.hospitalId,
    draft.hospitalName,
    draft.manualDestination.address,
    draft.manualDestination.lat,
    draft.manualDestination.lng,
    draft.pickup.lat,
    draft.pickup.lng,
    pickupAddress,
    draft.trackingToken,
    hydrated
  ]);

  function patch(values: Partial<BookingDraft>) {
    setDraft((current) => ({ ...current, ...values }));
  }

  function goTo(step: number) {
    patch({ currentStep: step });
  }

  function submitBooking() {
    setQuoteError(null);
    const parsed = bookingCreateSchema.safeParse({
      categoryId: draft.categoryId,
      pickupLat: draft.pickup.lat,
      pickupLng: draft.pickup.lng,
      pickupAddress: draft.pickup.address,
      hospitalId: draft.hospitalId,
      destinationLat: draft.hospitalId ? null : draft.manualDestination.lat,
      destinationLng: draft.hospitalId ? null : draft.manualDestination.lng,
      destinationText: draft.hospitalId ? draft.hospitalName || 'Selected hospital' : draft.manualDestination.address,
      customerName: draft.contact.customerName,
      customerPhone: draft.contact.customerPhone,
      relationship: draft.contact.relationship,
      conditionNote: draft.contact.conditionNote || undefined
    });

    if (!parsed.success) {
      setQuoteError(zodMessage(parsed.error));
      const fieldErrors = zodFieldErrors(parsed.error);
      if (Object.keys(fieldErrors).length > 0) goTo(4);
      return;
    }

    startBooking(async () => {
      try {
        const response = await fetch('/api/book', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed.data)
        });
        const payload: unknown = await response.json();
        const result = bookingCreateResponseSchema.safeParse(payload);
        if (!response.ok || !result.success || !result.data.bookingId || !result.data.trackingToken) {
          setQuoteError(result.success ? result.data.error || 'Could not create the booking.' : 'Could not create the booking.');
          return;
        }
        setDraft((current) => ({
          ...current,
          bookingId: result.data.bookingId ?? null,
          trackingToken: result.data.trackingToken ?? null,
          quote: result.data.quote ?? current.quote
        }));
      } catch {
        setQuoteError('Booking service is unavailable. Please try again.');
      }
    });
  }

  function startNew() {
    window.sessionStorage.removeItem(storageKey);
    setDraft(emptyBookingDraft);
    setQuoteError(null);
  }

  if (!hydrated) {
    return <div className="h-96 animate-pulse rounded-lg bg-surface" />;
  }

  const selectedCategory = categories.find((category) => category.id === draft.categoryId);
  const enquiryOnly = Boolean(selectedCategory?.is_enquiry_only);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <PageHeader
        title="Book an ambulance"
        description="Five quick steps. Your progress is saved if you refresh this page."
      />
      <StepIndicator current={draft.currentStep} total={5} />
      <CallFallback phone={supportPhone} />

      {categories.length === 0 && (
        <Alert variant="emergency">
          <AlertDescription>No ambulance categories are available right now. Please call us directly.</AlertDescription>
        </Alert>
      )}

      {quoteError && draft.currentStep !== 5 && (
        <Alert variant="emergency">
          <AlertDescription>{quoteError}</AlertDescription>
        </Alert>
      )}

      {draft.currentStep === 1 && (
        <PickupStep
          value={draft.pickup}
          onChange={(pickup) => patch({ pickup, quote: null })}
          onNext={() => goTo(2)}
        />
      )}

      {draft.currentStep === 2 && (
        <CategoryStep
          categories={categories}
          selectedId={draft.categoryId}
          enquiry={draft.enquiry}
          onSelect={(categoryId) => patch({ categoryId, quote: null })}
          onEnquiryChange={(enquiry) => patch({ enquiry })}
          onBack={() => goTo(1)}
          onNext={() => goTo(3)}
        />
      )}

      {draft.currentStep === 3 && (
        <HospitalStep
          pickup={draft.pickup}
          selectedHospitalId={draft.hospitalId}
          manualDestination={draft.manualDestination}
          onSelectHospital={(hospital: NearbyHospital | null, manual) =>
            patch({
              hospitalId: hospital?.id ?? null,
              hospitalName: hospital?.name ?? null,
              manualDestination: manual,
              quote: null
            })
          }
          onManualChange={(manualDestination) => patch({ manualDestination, hospitalId: null, hospitalName: null, quote: null })}
          onBack={() => goTo(2)}
          onNext={() => goTo(4)}
        />
      )}

      {draft.currentStep === 4 && (
        <ContactStep
          value={draft.contact}
          onChange={(contact) => patch({ contact })}
          onBack={() => goTo(3)}
          onNext={() => goTo(5)}
        />
      )}

      {draft.currentStep === 5 && !draft.trackingToken && (
        <FareStep
          quote={draft.quote}
          loading={quoteLoading || bookingPending}
          error={quoteError}
          onBack={() => goTo(4)}
          onSubmit={submitBooking}
        />
      )}

      {draft.currentStep === 5 && draft.trackingToken && (
        <>
          <PaymentStep
            trackingToken={draft.trackingToken}
            amountInr={resume?.amountInr ?? draft.quote?.bookingFee ?? 0}
            keyId={razorpayKeyId}
            customerName={draft.contact.customerName || resume?.customerName || ''}
            customerPhone={draft.contact.customerPhone}
          />
          <Button type="button" variant="outline" onClick={startNew} className="w-full">
            Start another booking
          </Button>
        </>
      )}

      {enquiryOnly && draft.currentStep === 2 && (
        <p className="text-center text-xs text-navy-400">
          Enquiry-only services do not create a payment booking.
        </p>
      )}
    </div>
  );
}
