import Link from 'next/link';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export type LegalSection = {
  heading: string;
  paragraphs: string[];
};

export function LegalDocument({
  title,
  summary,
  sections
}: {
  title: string;
  summary: string;
  sections: LegalSection[];
}) {
  return (
    <div className="container max-w-4xl py-12 sm:py-16">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Draft - to be legally reviewed
        </p>
        <p className="mt-1 text-xs leading-relaxed text-amber-800">
          This document is an operating draft for SERVICEASY. It must be reviewed by qualified legal counsel and
          adapted to applicable law before it is relied on as a binding policy.
        </p>
      </div>

      <h1 className="mt-10 text-3xl font-extrabold sm:text-4xl">{title}</h1>
      <p className="mt-3 text-base leading-relaxed text-navy-600">{summary}</p>

      <div className="mt-8 space-y-5">
        {sections.map((section) => (
          <Card key={section.heading}>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">{section.heading}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-sm leading-relaxed text-navy-600">
                  {paragraph}
                </p>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-10 rounded-xl bg-navy p-6 text-white">
        <Badge variant="emergency" className="mb-3">Questions?</Badge>
        <p className="text-sm text-navy-100">
          For help with a booking, a payment or a refund, call our 24/7 support line or review the booking flow.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild variant="emergency" size="sm">
            <Link href="/contact">Contact us <ArrowRight className="h-4 w-4" /></Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="border-white/30 bg-transparent text-white hover:bg-white/10">
            <Link href="/how-it-works">How it works</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
