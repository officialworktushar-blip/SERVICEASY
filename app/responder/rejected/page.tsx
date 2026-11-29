import { redirect } from 'next/navigation';
import { ResponderStatusScreen } from '@/components/auth/responder-status-screen';
import { getCurrentUser } from '@/lib/auth';

export const metadata = { title: 'Application not approved' };

export default async function ResponderRejectedPage() {
  const context = await getCurrentUser();
  if (!context) redirect('/responder/login');
  if (context.profile.role !== 'responder') redirect('/');

  const status = context.responder?.approval_status ?? 'pending';
  if (status === 'approved') redirect('/responder');
  if (status !== 'rejected') redirect(`/responder/${status}`);

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <ResponderStatusScreen status="rejected" email={context.user.email} />
    </div>
  );
}
