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
          <CardTitle>Coming soon</CardTitle>
          <CardDescription>This screen will be available in a later phase.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-40 rounded-lg border border-dashed border-navy-200 bg-surface" />
        </CardContent>
      </Card>
    </div>
  );
}
