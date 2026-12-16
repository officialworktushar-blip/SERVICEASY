'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Save } from 'lucide-react';
import { saveSettingsAction } from '@/app/admin/settings/actions';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AppSettings } from '@/lib/settings';
import { settingsMutationSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

export function SettingsForm({ settings, updatedAt }: { settings: AppSettings; updatedAt?: string | null }) {
  const router = useRouter();
  const [form, setForm] = useState<AppSettings>(settings);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function setNumber(key: Exclude<keyof AppSettings, 'supportPhone'>, value: string) {
    setForm((current) => {
      const next = { ...current };
      next[key] = value === '' ? Number.NaN : Number(value);
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccess(null);

    const parsed = settingsMutationSchema.safeParse(form);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    const data = new FormData();
    Object.entries(parsed.data).forEach(([key, value]) => data.set(key, String(value)));

    startTransition(async () => {
      try {
        const result = await saveSettingsAction(data);
        if (!result.ok) {
          setError(result.error || 'Could not save settings.');
          setFieldErrors(result.fieldErrors || {});
          return;
        }
        if (result.auditWarning && result.message) setError(result.message);
        else setSuccess(result.message || 'Settings saved.');
        router.refresh();
      } catch {
        setError('Could not save settings. Please try again.');
      }
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="These values control booking fees, dispatch radius and responder timeouts."
        action={
          updatedAt ? (
            <p className="text-xs text-navy-400">Last updated {new Date(updatedAt).toLocaleString()}</p>
          ) : undefined
        }
      />

      {error && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert variant="success">
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="max-w-4xl space-y-5" noValidate>
        <section className="rounded-lg border border-navy-100 bg-white p-5">
          <h2 className="text-lg font-bold">Dispatch</h2>
          <p className="mt-1 text-sm text-navy-400">Search expands step by step until an ambulance accepts.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="initialRadiusKm">Initial radius (km)</Label>
              <Input
                id="initialRadiusKm"
                type="number"
                min={1}
                max={200}
                value={Number.isNaN(form.initialRadiusKm) ? '' : form.initialRadiusKm}
                onChange={(event) => setNumber('initialRadiusKm', event.target.value)}
              />
              {fieldErrors.initialRadiusKm && <p className="text-xs text-emergency-700">{fieldErrors.initialRadiusKm}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="radiusStepKm">Expansion step (km)</Label>
              <Input
                id="radiusStepKm"
                type="number"
                min={1}
                max={100}
                value={Number.isNaN(form.radiusStepKm) ? '' : form.radiusStepKm}
                onChange={(event) => setNumber('radiusStepKm', event.target.value)}
              />
              {fieldErrors.radiusStepKm && <p className="text-xs text-emergency-700">{fieldErrors.radiusStepKm}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="expandEverySeconds">Expand every (seconds)</Label>
              <Input
                id="expandEverySeconds"
                type="number"
                min={15}
                max={600}
                value={Number.isNaN(form.expandEverySeconds) ? '' : form.expandEverySeconds}
                onChange={(event) => setNumber('expandEverySeconds', event.target.value)}
              />
              {fieldErrors.expandEverySeconds && (
                <p className="text-xs text-emergency-700">{fieldErrors.expandEverySeconds}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxRadiusKm">Max radius (km)</Label>
              <Input
                id="maxRadiusKm"
                type="number"
                min={1}
                max={200}
                value={Number.isNaN(form.maxRadiusKm) ? '' : form.maxRadiusKm}
                onChange={(event) => setNumber('maxRadiusKm', event.target.value)}
              />
              {fieldErrors.maxRadiusKm && <p className="text-xs text-emergency-700">{fieldErrors.maxRadiusKm}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="notifyCount">Responders notified at once</Label>
              <Input
                id="notifyCount"
                type="number"
                min={1}
                max={30}
                value={Number.isNaN(form.notifyCount) ? '' : form.notifyCount}
                onChange={(event) => setNumber('notifyCount', event.target.value)}
              />
              {fieldErrors.notifyCount && <p className="text-xs text-emergency-700">{fieldErrors.notifyCount}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="acceptTimeoutSeconds">Accept timeout (seconds)</Label>
              <Input
                id="acceptTimeoutSeconds"
                type="number"
                min={15}
                max={900}
                value={Number.isNaN(form.acceptTimeoutSeconds) ? '' : form.acceptTimeoutSeconds}
                onChange={(event) => setNumber('acceptTimeoutSeconds', event.target.value)}
              />
              {fieldErrors.acceptTimeoutSeconds && (
                <p className="text-xs text-emergency-700">{fieldErrors.acceptTimeoutSeconds}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="vendorOfferCount">Vendors offered at once</Label>
              <Input
                id="vendorOfferCount"
                type="number"
                min={1}
                max={30}
                value={Number.isNaN(form.vendorOfferCount) ? '' : form.vendorOfferCount}
                onChange={(event) => setNumber('vendorOfferCount', event.target.value)}
              />
              {fieldErrors.vendorOfferCount && (
                <p className="text-xs text-emergency-700">{fieldErrors.vendorOfferCount}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="vendorOfferTimeoutSeconds">Vendor offer timeout (seconds)</Label>
              <Input
                id="vendorOfferTimeoutSeconds"
                type="number"
                min={15}
                max={900}
                value={Number.isNaN(form.vendorOfferTimeoutSeconds) ? '' : form.vendorOfferTimeoutSeconds}
                onChange={(event) => setNumber('vendorOfferTimeoutSeconds', event.target.value)}
              />
              {fieldErrors.vendorOfferTimeoutSeconds && (
                <p className="text-xs text-emergency-700">{fieldErrors.vendorOfferTimeoutSeconds}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="responderStaleTimeoutSeconds">Ambulance stale timeout (seconds)</Label>
              <Input
                id="responderStaleTimeoutSeconds"
                type="number"
                min={15}
                max={600}
                value={Number.isNaN(form.responderStaleTimeoutSeconds) ? '' : form.responderStaleTimeoutSeconds}
                onChange={(event) => setNumber('responderStaleTimeoutSeconds', event.target.value)}
              />
              {fieldErrors.responderStaleTimeoutSeconds && (
                <p className="text-xs text-emergency-700">{fieldErrors.responderStaleTimeoutSeconds}</p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-navy-100 bg-white p-5">
          <h2 className="text-lg font-bold">Booking and support</h2>
          <p className="mt-1 text-sm text-navy-400">Fee is charged before dispatch. Support number appears on customer pages.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bookingFee">Booking fee (INR)</Label>
              <Input
                id="bookingFee"
                type="number"
                min={0}
                max={100000}
                value={Number.isNaN(form.bookingFee) ? '' : form.bookingFee}
                onChange={(event) => setNumber('bookingFee', event.target.value)}
              />
              {fieldErrors.bookingFee && <p className="text-xs text-emergency-700">{fieldErrors.bookingFee}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="supportPhone">Support phone</Label>
              <Input
                id="supportPhone"
                value={form.supportPhone}
                onChange={(event) => setForm((current) => ({ ...current, supportPhone: event.target.value }))}
              />
              {fieldErrors.supportPhone && <p className="text-xs text-emergency-700">{fieldErrors.supportPhone}</p>}
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <Button type="submit" variant="emergency" disabled={pending}>
            <Save className="h-4 w-4" />
            {pending ? 'Saving…' : 'Save settings'}
          </Button>
        </div>
      </form>
    </div>
  );
}
