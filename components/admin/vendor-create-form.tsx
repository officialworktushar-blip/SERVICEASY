'use client';

import { useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import {
  adminResetVendorPasswordAction,
  createVendorByAdminAction
} from '@/app/admin/vendors/actions';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { errorFieldValue } from '@/lib/error-fields';
import { adminVendorCreateSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

type FormState = {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  gstNo: string;
};

const emptyForm: FormState = {
  businessName: '',
  ownerName: '',
  phone: '',
  email: '',
  city: '',
  address: '',
  gstNo: ''
};

export function VendorCreateForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [existingVendor, setExistingVendor] = useState<{ vendorId: string; message: string } | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [, startTransition] = useTransition();

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setExistingVendor(null);

    const payload = {
      businessName: form.businessName,
      ownerName: form.ownerName,
      phone: form.phone,
      email: form.email,
      city: form.city,
      address: form.address.trim() === '' ? null : form.address,
      gstNo: form.gstNo.trim() === '' ? null : form.gstNo
    };
    const parsed = adminVendorCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    startTransition(async () => {
      try {
        const result = await createVendorByAdminAction(payload);
        if (!result.ok) {
          if (result.code === 'already_vendor' && result.vendorId) {
            setExistingVendor({ vendorId: result.vendorId, message: result.message });
            return;
          }
          setError(result.message || 'Could not create the vendor.');
          setFieldErrors(result.fieldErrors || {});
          return;
        }
        setCredentials(result.credentials);
        toast({
          title: 'Vendor created',
          description: result.message,
          variant: result.auditWarning ? 'default' : 'success'
        });
      } catch (err) {
        console.error('[admin/vendors/new] create failed', {
          step: 'client',
          email: form.email,
          message: err instanceof Error ? err.message : String(err),
          code: errorFieldValue(err, 'code'),
          details: errorFieldValue(err, 'details'),
          hint: errorFieldValue(err, 'hint')
        });
        setError('Could not create the vendor. Please try again.');
      }
    });
  }

  async function handleResetPassword() {
    if (!existingVendor) return;
    setResetBusy(true);
    try {
      const result = await adminResetVendorPasswordAction(existingVendor.vendorId);
      if (!result.ok) {
        toast({ title: 'Reset failed', description: result.message, variant: 'error' });
        return;
      }
      setCredentials(result.credentials);
      toast({
        title: 'Password reset',
        description: result.message,
        variant: result.auditWarning ? 'default' : 'success'
      });
    } catch (err) {
      console.error('[admin/vendors/new] reset password failed', {
        step: 'client',
        vendorId: existingVendor.vendorId,
        message: err instanceof Error ? err.message : String(err)
      });
      toast({ title: 'Reset failed', description: 'Could not reset the password. Please try again.', variant: 'error' });
    } finally {
      setResetBusy(false);
    }
  }

  async function copyCredentials() {
    if (!credentials) return;
    const text = `Email: ${credentials.email}\nPassword: ${credentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Select the credentials and copy them manually.', variant: 'error' });
    }
  }

  if (credentials) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <PageHeader
          title="Vendor created"
          description="Share these credentials with the vendor. They are shown only once."
        />
        <Card>
          <CardHeader>
            <CardTitle>Login credentials</CardTitle>
            <CardDescription>
              The vendor signs in at /vendor/login. This temporary password is shown only once — copy it now.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Alert variant="emergency">
              <AlertDescription>Shown only once. Store these credentials securely.</AlertDescription>
            </Alert>
            <div className="rounded-lg border border-navy-100 bg-surface p-4 font-mono text-sm">
              <p>
                <span className="text-navy-400">Email: </span>
                {credentials.email}
              </p>
              <p>
                <span className="text-navy-400">Password: </span>
                {credentials.password}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void copyCredentials()}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy credentials'}
              </Button>
              <Button type="button" variant="emergency" onClick={() => router.push('/admin/vendors')}>
                Back to vendors
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin/vendors">
          <ArrowLeft className="h-4 w-4" />
          All vendors
        </Link>
      </Button>
      <PageHeader
        title="Add vendor"
        description="Create an approved vendor account directly. The vendor can sign in immediately."
      />
      <Card>
        <CardHeader>
          <CardTitle>Vendor details</CardTitle>
          <CardDescription>
            A temporary password is generated automatically and shown once after creation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {existingVendor && (
              <Alert variant="emergency">
                <AlertDescription className="space-y-2">
                  <p>{existingVendor.message}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/vendors/${existingVendor.vendorId}`}>Open vendor</Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resetBusy}
                      onClick={() => void handleResetPassword()}
                    >
                      {resetBusy ? 'Resetting…' : 'Reset password'}
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="business-name">Business name</Label>
                <Input
                  id="business-name"
                  value={form.businessName}
                  onChange={(event) => update('businessName', event.target.value)}
                />
                {fieldErrors.businessName && (
                  <p className="text-xs text-emergency-700">{fieldErrors.businessName}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="owner-name">Owner name</Label>
                <Input
                  id="owner-name"
                  value={form.ownerName}
                  onChange={(event) => update('ownerName', event.target.value)}
                />
                {fieldErrors.ownerName && (
                  <p className="text-xs text-emergency-700">{fieldErrors.ownerName}</p>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vendor-phone">Phone</Label>
                <Input
                  id="vendor-phone"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(event) => update('phone', event.target.value)}
                />
                {fieldErrors.phone && <p className="text-xs text-emergency-700">{fieldErrors.phone}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-email">Email</Label>
                <Input
                  id="vendor-email"
                  type="email"
                  value={form.email}
                  onChange={(event) => update('email', event.target.value)}
                />
                {fieldErrors.email && <p className="text-xs text-emergency-700">{fieldErrors.email}</p>}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="vendor-city">City</Label>
                <Input
                  id="vendor-city"
                  value={form.city}
                  onChange={(event) => update('city', event.target.value)}
                />
                {fieldErrors.city && <p className="text-xs text-emergency-700">{fieldErrors.city}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-gst">GST number (optional)</Label>
                <Input
                  id="vendor-gst"
                  value={form.gstNo}
                  onChange={(event) => update('gstNo', event.target.value)}
                />
                {fieldErrors.gstNo && <p className="text-xs text-emergency-700">{fieldErrors.gstNo}</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="vendor-address">Business address</Label>
              <Input
                id="vendor-address"
                value={form.address}
                onChange={(event) => update('address', event.target.value)}
              />
              {fieldErrors.address && <p className="text-xs text-emergency-700">{fieldErrors.address}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.push('/admin/vendors')}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency">
                Create vendor
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
