import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { logoutAction } from '@/lib/auth/actions';
import { requireResponder } from '@/lib/auth';
import { titleCase } from '@/lib/utils';

export const metadata = { title: 'Profile' };

export default async function ResponderProfilePage() {
  const context = await requireResponder();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="mt-1 text-sm text-navy-500">Your responder account details.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{context.profile.full_name || 'Responder'}</CardTitle>
          <CardDescription>Approved responder account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-navy-400">Email</span>
            <span className="font-medium">{context.user.email || '—'}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-navy-400">Phone</span>
            <span className="font-medium">{context.user.phone || '—'}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-navy-400">Approval</span>
            <Badge variant="success">
              {titleCase(context.responder?.approval_status || 'pending')}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-navy-400">Status</span>
            <span className="font-medium">{titleCase(context.responder?.status || 'offline')}</span>
          </div>
          <form action={logoutAction} className="pt-2">
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
