'use client';

import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import {
  defaultRedirectForPortal,
  loginFailureSchema,
  loginSuccessSchema,
  type LoginPortal
} from '@/lib/auth/login-contract';
import { createClient } from '@/lib/supabase/client';
import { loginSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

type Mode = 'admin' | 'responder' | 'vendor' | 'customer';

export function LoginForm({ mode, next }: { mode: Mode; next?: string }) {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [resending, setResending] = useState(false);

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
    setShowResend(false);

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
      const payload: unknown = await response.json().catch(() => null);
      const portal: LoginPortal = mode === 'responder' ? 'driver' : mode;

      if (response.ok) {
        const success = loginSuccessSchema.safeParse(payload);
        if (success.success) {
          const { redirectTo, message } = success.data;
          if (message) {
            toast({ title: 'Signed in', description: message, variant: 'default' });
          }
          window.location.assign(redirectTo);
          return;
        }

        const keys = payload !== null && typeof payload === 'object' ? Object.keys(payload) : [];
        console.warn('[auth/login] successful response did not match the login contract', {
          status: response.status,
          keys
        });
        window.location.assign(defaultRedirectForPortal(portal));
        return;
      }

      const failure = loginFailureSchema.safeParse(payload);
      const data = failure.success ? failure.data : null;
      setError(data?.error || 'Login failed, please try again');
      if (data?.fieldErrors) {
        const nextFieldErrors: Record<string, string> = {};
        for (const [key, messages] of Object.entries(data.fieldErrors)) {
          const first = messages[0];
          if (first) nextFieldErrors[key] = first;
        }
        setFieldErrors(nextFieldErrors);
      }
      setShowResend(data?.code === 'email_not_confirmed');
    } catch {
      setError('Unable to reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResending(true);
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({ type: 'signup', email });
      if (resendError) {
        toast({
          title: 'Could not resend the email',
          description: 'Please try again in a moment.',
          variant: 'error'
        });
      } else {
        toast({
          title: 'Confirmation email sent',
          description: 'Check your inbox for the confirmation link.',
          variant: 'success'
        });
      }
    } catch {
      toast({
        title: 'Could not resend the email',
        description: 'Please try again in a moment.',
        variant: 'error'
      });
    } finally {
      setResending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {showResend && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => void handleResend()}
          disabled={resending || submitting}
        >
          {resending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Sending…
            </>
          ) : (
            'Resend confirmation email'
          )}
        </Button>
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
