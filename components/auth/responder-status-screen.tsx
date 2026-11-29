import Link from 'next/link';
import { Clock, PauseCircle, XCircle, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { logoutAction } from '@/lib/auth/actions';

type Status = 'pending' | 'rejected' | 'suspended';

const content: Record<Status, { title: string; description: string; icon: LucideIcon; badge: string }> = {
  pending: {
    title: 'Waiting for admin approval',
    description:
      'Your responder account has been created. An administrator will review your details shortly. Come back after approval to start accepting trips.',
    icon: Clock,
    badge: 'Under review'
  },
  rejected: {
    title: 'Application not approved',
    description:
      'Your responder application was not approved. If you believe this is a mistake, contact support with your registered email address.',
    icon: XCircle,
    badge: 'Not approved'
  },
  suspended: {
    title: 'Account suspended',
    description:
      'Your responder account is temporarily suspended and cannot accept trips. Contact support to restore access.',
    icon: PauseCircle,
    badge: 'Suspended'
  }
};

export function ResponderStatusScreen({ status, email }: { status: Status; email?: string | null }) {
  const item = content[status];
  const Icon = item.icon;

  return (
    <div className="mx-auto w-full max-w-xl">
      <Card className="text-center">
        <CardHeader className="items-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-emergency-50 text-emergency">
            <Icon className="h-7 w-7" />
          </span>
          <Badge variant={status === 'pending' ? 'warning' : 'emergency'}>{item.badge}</Badge>
          <CardTitle className="mt-2 text-2xl">{item.title}</CardTitle>
          <CardDescription className="max-w-md">{item.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {email && <p className="text-sm text-navy-600">Signed in as {email}</p>}
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button asChild variant="default">
              <Link href="/responder/profile">Manage documents</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/">Back to home</Link>
            </Button>
            <form action={logoutAction}>
              <Button type="submit" variant="ghost">
                Sign out
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
