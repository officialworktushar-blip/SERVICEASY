'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { emailSchema } from '@/lib/validation';

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80, 'Keep the name under 80 characters'),
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+?91)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number'),
  email: emailSchema,
  message: z
    .string()
    .trim()
    .min(10, 'Tell us a little more — at least 10 characters')
    .max(1000, 'Keep the message under 1000 characters')
});

type ContactValues = z.infer<typeof contactSchema>;
type ContactField = keyof ContactValues;

const emptyValues: ContactValues = { name: '', phone: '', email: '', message: '' };

function isContactField(value: unknown): value is ContactField {
  return value === 'name' || value === 'phone' || value === 'email' || value === 'message';
}

export function ContactForm({ phone }: { phone: string }) {
  const [values, setValues] = useState<ContactValues>(emptyValues);
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>({});
  const [submitted, setSubmitted] = useState(false);

  function update(field: ContactField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = contactSchema.safeParse(values);
    if (!parsed.success) {
      const nextErrors: Partial<Record<ContactField, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (isContactField(field) && !nextErrors[field]) nextErrors[field] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <Card className="border-emerald-200 bg-emerald-50">
        <CardHeader className="items-center text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-700" />
          <CardTitle>Thank you, {values.name.split(' ')[0]}</CardTitle>
          <CardDescription>Your details have been checked and are ready for our support team.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center text-sm text-navy-600">
          <p>
            For an immediate response, call us at <strong>{phone}</strong>. Our team is available 24/7.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setValues(emptyValues);
              setSubmitted(false);
            }}
          >
            Send another message
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Send us a message</CardTitle>
        <CardDescription>Fields marked with an asterisk are required.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="contact-name">Full name *</Label>
              <Input
                id="contact-name"
                value={values.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Your name"
                aria-invalid={Boolean(errors.name)}
              />
              {errors.name && <p className="text-xs font-medium text-emergency-700">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact-phone">Mobile number *</Label>
              <Input
                id="contact-phone"
                inputMode="tel"
                value={values.phone}
                onChange={(event) => update('phone', event.target.value)}
                placeholder="9876543210"
                aria-invalid={Boolean(errors.phone)}
              />
              {errors.phone && <p className="text-xs font-medium text-emergency-700">{errors.phone}</p>}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-email">Email address *</Label>
            <Input
              id="contact-email"
              type="email"
              value={values.email}
              onChange={(event) => update('email', event.target.value)}
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && <p className="text-xs font-medium text-emergency-700">{errors.email}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact-message">How can we help? *</Label>
            <Textarea
              id="contact-message"
              value={values.message}
              onChange={(event) => update('message', event.target.value)}
              placeholder="Tell us about your pickup location, timing or question"
              className="min-h-32"
              aria-invalid={Boolean(errors.message)}
            />
            {errors.message && <p className="text-xs font-medium text-emergency-700">{errors.message}</p>}
          </div>
          <Button type="submit" variant="emergency" className="w-full">
            <Send className="h-4 w-4" /> Submit message
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
