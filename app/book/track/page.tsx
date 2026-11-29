'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { CallFallback } from '@/components/booking/call-fallback';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { publicEnv } from '@/lib/env';
import { trackingTokenSchema } from '@/lib/validation';

export default function BookTrackPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = trackingTokenSchema.safeParse(token.trim());
    if (!parsed.success) {
      setError('Enter the tracking token from your booking confirmation.');
      return;
    }
    router.push(`/track/${parsed.data}`);
  }

  return (
    <main className="container max-w-xl py-6 sm:py-10">
      <div className="space-y-4">
        <PageHeader title="Track a booking" description="Enter the tracking token sent when your booking was created." />
        <CallFallback phone={publicEnv.supportPhone} />
        <Card>
          <CardHeader>
            <CardTitle>Find your ambulance</CardTitle>
            <CardDescription>Live tracking will be enabled soon. Status details are available now.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4" noValidate>
              {error && (
                <Alert variant="emergency">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label htmlFor="tracking-token">Tracking token</Label>
                <Input
                  id="tracking-token"
                  value={token}
                  onChange={(event) => {
                    setToken(event.target.value);
                    setError(null);
                  }}
                  placeholder="Paste your token"
                  className="font-mono text-xs"
                />
              </div>
              <Button type="submit" variant="emergency" className="w-full">
                <Search className="h-4 w-4" /> Track booking
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
