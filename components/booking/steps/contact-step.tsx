'use client';

import { UserRound } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { contactDetailsSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import type { BookingContact } from '../types';
import { StepActions } from '../step-actions';

function isRelationship(value: string): value is BookingContact['relationship'] {
  return value === 'self' || value === 'family' || value === 'friend' || value === 'colleague' || value === 'other';
}

export function ContactStep({
  value,
  onChange,
  onNext,
  onBack
}: {
  value: BookingContact;
  onChange: (value: BookingContact) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  function handleContinue() {
    const parsed = contactDetailsSchema.safeParse(value);
    if (!parsed.success) {
      window.alert(zodMessage(parsed.error));
      const errors = zodFieldErrors(parsed.error);
      const firstKey = Object.keys(errors)[0];
      if (firstKey) document.getElementById(`contact-${firstKey}`)?.focus();
      return;
    }
    onChange({ ...value, customerPhone: parsed.data.customerPhone });
    onNext();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserRound className="h-5 w-5 text-emergency" /> Patient and contact details
        </CardTitle>
        <CardDescription>We share these only with the assigned ambulance crew.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="contact-customerName">Contact name</Label>
            <Input
              id="contact-customerName"
              value={value.customerName}
              onChange={(event) => onChange({ ...value, customerName: event.target.value })}
              placeholder="Full name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-customerPhone">Indian mobile number</Label>
            <Input
              id="contact-customerPhone"
              inputMode="tel"
              value={value.customerPhone}
              onChange={(event) => onChange({ ...value, customerPhone: event.target.value })}
              placeholder="9876543210"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="contact-relationship">Relationship to patient</Label>
          <Select
            value={value.relationship}
            onValueChange={(relationship) => {
              if (isRelationship(relationship)) onChange({ ...value, relationship });
            }}
          >
            <SelectTrigger id="contact-relationship">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="self">Myself</SelectItem>
              <SelectItem value="family">Family member</SelectItem>
              <SelectItem value="friend">Friend</SelectItem>
              <SelectItem value="colleague">Colleague</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="contact-conditionNote">Patient condition (optional)</Label>
          <Textarea
            id="contact-conditionNote"
            value={value.conditionNote}
            onChange={(event) => onChange({ ...value, conditionNote: event.target.value })}
            placeholder="Symptoms, mobility needs, oxygen requirement or anything the paramedic should know"
          />
        </div>
        <StepActions onBack={onBack} onNext={handleContinue} />
      </CardContent>
    </Card>
  );
}
