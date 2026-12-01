import Link from 'next/link';
import { Clock, PauseCircle, Phone, XCircle, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { logoutAction } from '@/lib/auth/actions';

type Status = 'pending' | 'rejected' | 'suspended';

const content: Record<Status, { title: string; description: string; icon: LucideIcon; badge: string }> = {
  pending: {
    title: 'Your account is under review',
    description:
      'We will activate your account after admin approval. You will be able to accept trips once your application is approved.',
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

export function ResponderStatusScreen({
  status,
  email,
  supportPhone
}: {
  status: Status;
  email?: string | null;
  supportPhone: string;
}) {
  const item = content[status];
  const Icon = item.icon;

  return (
    <div className="mx-auto w-full max-w-xl">
      <Card className="text-center">
        <CardHeader className="items-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-emergency-50 text-emergency">
            <Icon className="h-7 w-7" aria-hidden="true" />
          </span>
          <Badge variant={status === 'pending' ? 'warning' : 'emergency'}>{item.badge}</Badge>
          <CardTitle className="mt-2 text-2xl">{item.title}</CardTitle>
          <CardDescription className="max-w-md">{item.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {email ? <p className="text-sm text-navy-600">Signed in as {email}</p> : null}
          <a
            href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`}
            className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-navy hover:text-emergency"
          >
            <Phone className="h-4 w-4 text-emergency" aria-hidden="true" />
            Support: {supportPhone}
          </a>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            {status !== 'suspended' && (
              <Button asChild variant={status === 'pending' ? 'default' : 'outline'}>
                <Link href={status === 'pending' ? '/responder/profile#documents' : '/responder/profile'}>
                  {status === 'pending' ? 'Complete your profile' : 'Manage documents'}
                </Link>
              </Button>
            )}
            <form action={logoutAction}>
              <Button type="submit" variant={status === 'pending' ? 'outline' : 'default'}>
                Logout
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
