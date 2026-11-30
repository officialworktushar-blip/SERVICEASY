'use client';

import { MapPin } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LocationPicker, type PickedLocation } from '@/src/components/map';
import { StepActions } from '../step-actions';

export function PickupStep({
  value,
  onChange,
  onNext
}: {
  value: PickedLocation;
  onChange: (value: PickedLocation) => void;
  onNext: () => void;
}) {
  const ready = value.lat !== null && value.lng !== null && value.address.trim().length >= 5;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-emergency" /> Where should the ambulance pick you up?
        </CardTitle>
        <CardDescription>
          Use GPS, search an address, or drag the pin. We reverse-geocode the pin so the driver sees the exact place.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <LocationPicker value={value} onChange={onChange} />
        {!ready && (
          <p className="text-xs text-navy-400">
            Add a pin and a full address to continue.
          </p>
        )}
        <StepActions onNext={onNext} disabled={!ready} />
      </CardContent>
    </Card>
  );
}
