import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function ResponderPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-navy-500">{description}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Responder workspace</CardTitle>
          <CardDescription>
            Keep your availability on and your location shared while you are on duty so dispatch can reach you.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-relaxed text-navy-600">
          <p>
            New requests appear in your dashboard as soon as dispatch sends them. Accept a request only when you can
            reach the pickup point, then update the trip status at each stage so the customer&apos;s tracking link stays
            accurate.
          </p>
          <Button asChild variant="outline">
            <Link href="/responder">Go to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
