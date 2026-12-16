'use client';

import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { registerVendorAction } from '@/app/vendor/_actions/register';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  vendorRegisterSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

const registerResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
  error: z.string().optional(),
  fieldErrors: z.record(z.string()).optional(),
  needsConfirmation: z.boolean().optional(),
  redirectTo: z.string().optional().nullable()
});

type VendorRegisterFormState = {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  password: string;
  city: string;
  address: string;
  gstNo: string;
};

const emptyForm: VendorRegisterFormState = {
  businessName: '',
  ownerName: '',
  phone: '',
  email: '',
  password: '',
  city: '',
  address: '',
  gstNo: ''
};

export function VendorRegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState<VendorRegisterFormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  function update(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = vendorRegisterSchema.safeParse(form);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    setSubmitting(true);
    try {
      const payload: unknown = await registerVendorAction(parsed.data);
      const response = registerResponseSchema.safeParse(payload);
      if (!response.success) {
        setError('Unable to complete registration. Please try again.');
        return;
      }

      const data = response.data;
      if (!data.ok) {
        setError(data.error || data.message || 'Unable to complete registration.');
        setFieldErrors(data.fieldErrors || {});
        return;
      }

      if (data.needsConfirmation || !data.redirectTo) {
        setConfirmationMessage(data.message);
        return;
      }

      router.replace(data.redirectTo);
      router.refresh();
    } catch {
      setError('Unable to reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmationMessage) {
    return (
      <Alert variant="success">
        <AlertTitle>Registration received</AlertTitle>
        <AlertDescription>{confirmationMessage}</AlertDescription>
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vendor-business">Business name</Label>
          <Input
            id="vendor-business"
            value={form.businessName}
            onChange={(event) => update('businessName', event.target.value)}
            aria-invalid={Boolean(fieldErrors.businessName)}
            disabled={submitting}
          />
          {fieldErrors.businessName && <p className="text-xs font-medium text-emergency-700">{fieldErrors.businessName}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="vendor-owner">Owner name</Label>
          <Input
            id="vendor-owner"
            value={form.ownerName}
            onChange={(event) => update('ownerName', event.target.value)}
            aria-invalid={Boolean(fieldErrors.ownerName)}
            disabled={submitting}
          />
          {fieldErrors.ownerName && <p className="text-xs font-medium text-emergency-700">{fieldErrors.ownerName}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vendor-phone">Phone number</Label>
          <Input
            id="vendor-phone"
            type="tel"
            placeholder="9876543210"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            aria-invalid={Boolean(fieldErrors.phone)}
            disabled={submitting}
          />
          {fieldErrors.phone && <p className="text-xs font-medium text-emergency-700">{fieldErrors.phone}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="vendor-email">Email address</Label>
          <Input
            id="vendor-email"
            type="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            disabled={submitting}
          />
          {fieldErrors.email && <p className="text-xs font-medium text-emergency-700">{fieldErrors.email}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vendor-password">Password</Label>
        <Input
          id="vendor-password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={form.password}
          onChange={(event) => update('password', event.target.value)}
          aria-invalid={Boolean(fieldErrors.password)}
          disabled={submitting}
        />
        {fieldErrors.password && <p className="text-xs font-medium text-emergency-700">{fieldErrors.password}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vendor-city">City</Label>
          <Input
            id="vendor-city"
            value={form.city}
            onChange={(event) => update('city', event.target.value)}
            aria-invalid={Boolean(fieldErrors.city)}
            disabled={submitting}
          />
          {fieldErrors.city && <p className="text-xs font-medium text-emergency-700">{fieldErrors.city}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="vendor-gst">GST number (optional)</Label>
          <Input
            id="vendor-gst"
            placeholder="27AAPFU0939F1ZV"
            value={form.gstNo ?? ''}
            onChange={(event) => update('gstNo', event.target.value)}
            aria-invalid={Boolean(fieldErrors.gstNo)}
            disabled={submitting}
          />
          {fieldErrors.gstNo && <p className="text-xs font-medium text-emergency-700">{fieldErrors.gstNo}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vendor-address">Business address</Label>
        <Input
          id="vendor-address"
          value={form.address}
          onChange={(event) => update('address', event.target.value)}
          aria-invalid={Boolean(fieldErrors.address)}
          disabled={submitting}
        />
        {fieldErrors.address && <p className="text-xs font-medium text-emergency-700">{fieldErrors.address}</p>}
      </div>

      <Button type="submit" variant="emergency" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Creating account…
          </>
        ) : (
          'Create partner account'
        )}
      </Button>
    </form>
  );
}
