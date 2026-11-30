'use client';

import { useState, useTransition } from 'react';
import { z } from 'zod';
import {
  Activity,
  Ambulance,
  Baby,
  HeartPulse,
  Plane,
  Snowflake,
  Truck,
  Wind,
  type LucideIcon
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn, formatCurrency } from '@/lib/utils';
import { enquiryCreateSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import type { BookingCategory, BookingEnquiry } from '../types';
import { StepActions } from '../step-actions';

const enquiryResponseSchema = z.object({
  error: z.string().optional(),
  fieldErrors: z.record(z.string()).optional()
});

const categoryIcons: Record<string, LucideIcon> = {
  'heart-pulse': HeartPulse,
  activity: Activity,
  wind: Wind,
  truck: Truck,
  baby: Baby,
  snowflake: Snowflake,
  plane: Plane,
  ambulance: Ambulance
};

export function CategoryStep({
  categories,
  selectedId,
  enquiry,
  onSelect,
  onEnquiryChange,
  onNext,
  onBack
}: {
  categories: BookingCategory[];
  selectedId: string;
  enquiry: BookingEnquiry;
  onSelect: (id: string) => void;
  onEnquiryChange: (value: BookingEnquiry) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [pending, startTransition] = useTransition();

  const selected = categories.find((category) => category.id === selectedId);

  function submitEnquiry() {
    setError(null);
    setFieldErrors({});
    if (!selected) return;

    const parsed = enquiryCreateSchema.safeParse({ ...enquiry, categoryId: selected.id });
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }
    const values = parsed.data;
    onEnquiryChange({ name: values.name, phone: values.phone, details: values.details });

    startTransition(async () => {
      try {
        const response = await fetch('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(values)
        });
        const payload: unknown = await response.json();
        const responseParsed = enquiryResponseSchema.safeParse(payload);
        const result: z.infer<typeof enquiryResponseSchema> = responseParsed.success ? responseParsed.data : {};
        if (!response.ok) {
          setError(result.error || 'Could not save your enquiry.');
          setFieldErrors(result.fieldErrors || {});
          return;
        }
        setSubmitted(true);
      } catch {
        setError('Enquiry service is unavailable. Please try again.');
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Choose an ambulance</CardTitle>
        <CardDescription>Pick the care level you need. Enquiry-only services are handled by our team.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {categories.map((category) => {
            const Icon = categoryIcons[category.icon] || Ambulance;
            const active = category.id === selectedId;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => {
                  onSelect(category.id);
                  setSubmitted(false);
                  setError(null);
                }}
                className={cn(
                  'rounded-lg border p-4 text-left transition',
                  active
                    ? 'border-emergency bg-emergency-50 shadow-card'
                    : 'border-navy-100 bg-white hover:border-navy-200'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-surface text-emergency">
                    <Icon className="h-5 w-5" />
                  </span>
                  {category.is_enquiry_only ? (
                    <Badge variant="warning">Enquiry</Badge>
                  ) : (
                    <span className="text-sm font-bold text-navy">{formatCurrency(category.base_price)}</span>
                  )}
                </div>
                <p className="mt-3 font-semibold">{category.name}</p>
                <p className="mt-1 text-xs text-navy-400">{category.description}</p>
                {!category.is_enquiry_only && (
                  <p className="mt-2 text-xs font-medium text-navy-500">
                    {formatCurrency(category.per_km_price)} per km after base fare
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {selected?.is_enquiry_only && (
          <div className="rounded-lg border border-emergency-200 bg-emergency-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold">Request a callback</h3>
              <Button type="button" variant="ghost" size="sm" onClick={onBack}>
                Back
              </Button>
            </div>
            <p className="mt-1 text-xs text-navy-500">
              Air ambulance requests need manual coordination. We will call you with availability and a quote.
            </p>
            {submitted ? (
              <Alert variant="success" className="mt-4">
                <AlertDescription>Enquiry saved. Our team will contact you shortly. You can call us directly below.</AlertDescription>
              </Alert>
            ) : (
              <div className="mt-4 grid gap-3">
                {error && (
                  <Alert variant="emergency">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="enquiry-name">Your name</Label>
                    <Input
                      id="enquiry-name"
                      value={enquiry.name}
                      onChange={(event) => onEnquiryChange({ ...enquiry, name: event.target.value })}
                    />
                    {fieldErrors.name && <p className="text-xs text-emergency-700">{fieldErrors.name}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="enquiry-phone">Indian mobile number</Label>
                    <Input
                      id="enquiry-phone"
                      inputMode="tel"
                      value={enquiry.phone}
                      onChange={(event) => onEnquiryChange({ ...enquiry, phone: event.target.value })}
                    />
                    {fieldErrors.phone && <p className="text-xs text-emergency-700">{fieldErrors.phone}</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="enquiry-details">Trip details</Label>
                  <Textarea
                    id="enquiry-details"
                    value={enquiry.details}
                    onChange={(event) => onEnquiryChange({ ...enquiry, details: event.target.value })}
                    placeholder="Pickup city, destination, patient condition and preferred time"
                  />
                  {fieldErrors.details && <p className="text-xs text-emergency-700">{fieldErrors.details}</p>}
                </div>
                <Button type="button" variant="emergency" onClick={submitEnquiry} disabled={pending}>
                  {pending ? 'Sending…' : 'Submit enquiry'}
                </Button>
              </div>
            )}
          </div>
        )}

        {selected && !selected.is_enquiry_only && (
          <StepActions onBack={onBack} onNext={onNext} disabled={!selected} />
        )}
        {!selected && <StepActions onBack={onBack} onNext={onNext} disabled />}
      </CardContent>
    </Card>
  );
}
