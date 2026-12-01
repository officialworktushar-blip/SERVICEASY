'use client';

import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  responderRegisterSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

type Category = { id: string; name: string };

const registerResponseSchema = z.object({
  error: z.string().optional(),
  fieldErrors: z.record(z.string()).optional(),
  emailConfirmationRequired: z.boolean().optional(),
  redirectTo: z.string().optional()
});

export function ResponderRegisterForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    vehicleNumber: '',
    categoryId: '',
    licenseNo: ''
  });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = responderRegisterSchema.safeParse(form);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/register-responder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data)
      });
      const payload: unknown = await response.json().catch(() => ({}));
      const responseParsed = registerResponseSchema.safeParse(payload);
      const data: z.infer<typeof registerResponseSchema> = responseParsed.success ? responseParsed.data : {};

      if (!response.ok) {
        setError(data.error || 'Unable to complete registration. Please try again.');
        setFieldErrors(data.fieldErrors || {});
        return;
      }

      if (data.emailConfirmationRequired) {
        setNeedsConfirmation(true);
        return;
      }

      router.push(data.redirectTo || '/responder/profile');
      router.refresh();
    } catch {
      setError('Unable to reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (needsConfirmation) {
    return (
      <Alert variant="success">
        <AlertTitle>Check your email</AlertTitle>
        <AlertDescription>
          Confirm your email address using the link we sent you. After that, sign in to see your
          approval status.
        </AlertDescription>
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

      <div className="space-y-2">
        <Label htmlFor="register-name">Full name</Label>
        <Input
          id="register-name"
          autoComplete="name"
          placeholder="Your full name"
          value={form.fullName}
          onChange={(event) => update('fullName', event.target.value)}
          aria-invalid={Boolean(fieldErrors.fullName)}
          disabled={submitting}
        />
        {fieldErrors.fullName && <p className="text-xs font-medium text-emergency-700">{fieldErrors.fullName}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="register-phone">Phone number</Label>
          <Input
            id="register-phone"
            type="tel"
            autoComplete="tel"
            placeholder="+919876543210"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            aria-invalid={Boolean(fieldErrors.phone)}
            disabled={submitting}
          />
          {fieldErrors.phone && <p className="text-xs font-medium text-emergency-700">{fieldErrors.phone}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-email">Email address</Label>
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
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
        <Label htmlFor="register-password">Password</Label>
        <Input
          id="register-password"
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
          <Label htmlFor="register-vehicle">Vehicle number</Label>
          <Input
            id="register-vehicle"
            placeholder="DL-01-AB-1234"
            value={form.vehicleNumber}
            onChange={(event) => update('vehicleNumber', event.target.value)}
            aria-invalid={Boolean(fieldErrors.vehicleNumber)}
            disabled={submitting}
          />
          {fieldErrors.vehicleNumber && (
            <p className="text-xs font-medium text-emergency-700">{fieldErrors.vehicleNumber}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-license">License number</Label>
          <Input
            id="register-license"
            placeholder="Driving license number"
            value={form.licenseNo}
            onChange={(event) => update('licenseNo', event.target.value)}
            aria-invalid={Boolean(fieldErrors.licenseNo)}
            disabled={submitting}
          />
          {fieldErrors.licenseNo && (
            <p className="text-xs font-medium text-emergency-700">{fieldErrors.licenseNo}</p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="register-category">Ambulance category</Label>
        <Select
          value={form.categoryId}
          onValueChange={(value) => update('categoryId', value)}
          disabled={submitting}
        >
          <SelectTrigger id="register-category" aria-invalid={Boolean(fieldErrors.categoryId)}>
            <SelectValue placeholder="Select a category" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {fieldErrors.categoryId && <p className="text-xs font-medium text-emergency-700">{fieldErrors.categoryId}</p>}
      </div>

      <Button type="submit" variant="emergency" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Creating account…
          </>
        ) : (
          'Create responder account'
        )}
      </Button>
    </form>
  );
}
