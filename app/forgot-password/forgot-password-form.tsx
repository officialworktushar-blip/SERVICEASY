'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { requestPasswordReset } from '@/app/forgot-password/actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const portalLabels: Record<string, string> = {
  admin: 'admin',
  vendor: 'partner',
  driver: 'driver'
};

function loginPathFor(portal: string | undefined): string {
  if (portal === 'admin') return '/admin/login';
  if (portal === 'driver') return '/responder/login';
  if (portal === 'vendor') return '/vendor/login';
  return '/login';
}

export function ForgotPasswordForm({ portal }: { portal?: string }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const label = portal && portalLabels[portal] ? portalLabels[portal] : 'account';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await requestPasswordReset({ email, portal });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSent(true);
    } catch {
      setError('Unable to reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Reset your password</CardTitle>
        <CardDescription>
          Enter the email address for your {label} account and we will send a reset link.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <div className="space-y-4">
            <Alert variant="success">
              <AlertDescription>
                If this email is registered, a reset link has been sent. Check your inbox and
                follow the link to choose a new password.
              </AlertDescription>
            </Alert>
            <Button asChild variant="outline" className="w-full">
              <Link href={loginPathFor(portal)}>Back to sign in</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="forgot-email">Email address</Label>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
              />
            </div>
            <Button type="submit" variant="emergency" className="w-full" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Sending…
                </>
              ) : (
                'Send reset link'
              )}
            </Button>
            <p className="text-center text-sm text-navy-600">
              <Link href={loginPathFor(portal)} className="font-semibold text-emergency hover:underline">
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
