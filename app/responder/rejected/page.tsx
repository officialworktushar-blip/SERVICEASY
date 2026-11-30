import { redirect } from 'next/navigation';
import { ResponderStatusScreen } from '@/components/auth/responder-status-screen';
import { getCurrentUser, logAuthRedirect } from '@/lib/auth';

export const metadata = { title: 'Application not approved' };

export default async function ResponderRejectedPage() {
  const context = await getCurrentUser();
  if (!context) redirect('/responder/login');
  if (context.profile.role !== 'responder') {
    logAuthRedirect('responder_status_wrong_role', {
      userId: context.user.id,
      role: context.profile.role
    });
    redirect('/unauthorized');
  }

  const status = context.responder?.approval_status ?? 'pending';
  if (status === 'approved') redirect('/responder');
  if (status !== 'rejected') redirect(`/responder/${status}`);

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <ResponderStatusScreen status="rejected" email={context.user.email} />
    </div>
  );
}
