'use client';

import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { loginSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

type Mode = 'admin' | 'responder' | 'vendor' | 'customer';

const loginResponseSchema = z.object({
  error: z.string().optional(),
  fieldErrors: z.record(z.string()).optional(),
  redirectTo: z.string().optional(),
  message: z.string().optional()
});

export function LoginForm({ mode, next }: { mode: Mode; next?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const label =
    mode === 'admin'
      ? 'Admin sign in'
      : mode === 'responder'
        ? 'Responder sign in'
        : mode === 'vendor'
          ? 'Vendor sign in'
          : 'Sign in';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({
      email,
      password,
      role: mode === 'customer' ? undefined : mode,
      next
    });

    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data)
      });
      const payload: unknown = await response.json().catch(() => ({}));
      const responseParsed = loginResponseSchema.safeParse(payload);
      const data: z.infer<typeof loginResponseSchema> = responseParsed.success ? responseParsed.data : {};

      if (!response.ok) {
        setError(data.error || 'Unable to sign in. Please try again.');
        setFieldErrors(data.fieldErrors || {});
        return;
      }

      if (!data.redirectTo) {
        setError('Unable to complete sign in. Please try again.');
        return;
      }

      if (data.message) {
        toast({ title: 'Signed in', description: data.message, variant: 'default' });
      }
      router.refresh();
      router.replace(data.redirectTo);
    } catch {
      setError('Unable to reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor={`${mode}-email`}>Email address</Label>
        <Input
          id={`${mode}-email`}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={Boolean(fieldErrors.email)}
          aria-describedby={fieldErrors.email ? `${mode}-email-error` : undefined}
          disabled={submitting}
        />
        {fieldErrors.email && (
          <p id={`${mode}-email-error`} className="text-xs font-medium text-emergency-700">
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${mode}-password`}>Password</Label>
        <Input
          id={`${mode}-password`}
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={Boolean(fieldErrors.password)}
          aria-describedby={fieldErrors.password ? `${mode}-password-error` : undefined}
          disabled={submitting}
        />
        {fieldErrors.password && (
          <p id={`${mode}-password-error`} className="text-xs font-medium text-emergency-700">
            {fieldErrors.password}
          </p>
        )}
      </div>

      <Button type="submit" variant="emergency" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
          </>
        ) : (
          label
        )}
      </Button>
    </form>
  );
}
