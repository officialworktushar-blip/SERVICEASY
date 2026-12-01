import { redirect } from 'next/navigation';
import { ResponderStatusScreen } from '@/components/auth/responder-status-screen';
import { getCurrentUser, logAuthRedirect } from '@/lib/auth';
import { responderHomePath } from '@/lib/responder-access';
import { defaultSettings, getAppSettings } from '@/lib/settings';

export const metadata = { title: 'Application not approved' };
export const dynamic = 'force-dynamic';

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
  if (status !== 'rejected') redirect(responderHomePath(status));

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch (error) {
    console.error('[responder/rejected] failed to load settings', error);
  }

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <ResponderStatusScreen status="rejected" email={context.user.email} supportPhone={supportPhone} />
    </div>
  );
}
