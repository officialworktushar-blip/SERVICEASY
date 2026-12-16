'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Ambulance } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';

export type AssignableVendor = {
  vendorId: string;
  vendorName: string;
  ambulances: { id: string; vehicleNumber: string }[];
};

const responseSchema = z.object({
  ok: z.boolean().optional(),
  error: z.string().optional(),
  auditWarning: z.boolean().optional()
});

export function BookingAssign({
  bookingId,
  isReassign,
  vendors
}: {
  bookingId: string;
  isReassign: boolean;
  vendors: AssignableVendor[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [ambulanceId, setAmbulanceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedVendor = useMemo(
    () => vendors.find((vendor) => vendor.vendorId === vendorId) ?? null,
    [vendorId, vendors]
  );

  const eligible = vendors.filter((vendor) => vendor.ambulances.length > 0);
  if (eligible.length === 0) return null;

  function openDialog() {
    setVendorId('');
    setAmbulanceId('');
    setError(null);
    setOpen(true);
  }

  async function submit() {
    if (!ambulanceId) {
      setError('Pick an ambulance first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/bookings/${bookingId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ambulanceId,
          mode: isReassign ? 'reassign' : 'assign'
        })
      });
      const payload = responseSchema.safeParse(await response.json().catch(() => ({})));
      if (!response.ok || !payload.success || payload.data.ok !== true) {
        setError(
          payload.success
            ? payload.data.error || 'The assignment could not be completed.'
            : 'The assignment could not be completed.'
        );
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError('The server could not be reached.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isReassign ? 'Reassign ambulance' : 'Assign ambulance'}</CardTitle>
        <CardDescription>
          Pick a verified, available ambulance from an approved vendor for this booking&apos;s category.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="sm" onClick={openDialog}>
              <Ambulance className="h-4 w-4" />
              {isReassign ? 'Reassign' : 'Assign'}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{isReassign ? 'Reassign this booking' : 'Assign this booking'}</DialogTitle>
              <DialogDescription>
                Only verified, active and available ambulances are listed.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {error && (
                <Alert variant="emergency">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label htmlFor="assign-vendor">Vendor</Label>
                <Select
                  value={vendorId}
                  onValueChange={(value) => {
                    setVendorId(value);
                    setAmbulanceId('');
                  }}
                >
                  <SelectTrigger id="assign-vendor">
                    <SelectValue placeholder="Select a vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligible.map((vendor) => (
                      <SelectItem key={vendor.vendorId} value={vendor.vendorId}>
                        {vendor.vendorName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="assign-ambulance">Ambulance</Label>
                <Select
                  value={ambulanceId}
                  onValueChange={setAmbulanceId}
                  disabled={!selectedVendor}
                >
                  <SelectTrigger id="assign-ambulance">
                    <SelectValue placeholder="Select an ambulance" />
                  </SelectTrigger>
                  <SelectContent>
                    {(selectedVendor?.ambulances ?? []).map((ambulance) => (
                      <SelectItem key={ambulance.id} value={ambulance.id}>
                        {ambulance.vehicleNumber}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="emergency"
                disabled={!ambulanceId || busy}
                onClick={() => void submit()}
              >
                {busy ? 'Assigning…' : isReassign ? 'Reassign' : 'Assign'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
