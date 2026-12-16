import { redirect } from 'next/navigation';
import { VendorStatusScreen } from '@/components/auth/vendor-status-screen';
import { getCurrentVendor, logAuthRedirect } from '@/lib/auth';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { vendorHomePath } from '@/lib/vendor-access';

export const metadata = { title: 'Approval pending' };
export const dynamic = 'force-dynamic';

export default async function VendorPendingPage() {
  const context = await getCurrentVendor();
  if (!context) {
    logAuthRedirect('vendor_status_missing', { status: 'pending' });
    redirect('/vendor/login');
  }

  const status = context.vendor.approval_status;
  if (status !== 'pending') redirect(vendorHomePath(status));

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch (error) {
    console.error('[vendor/pending] failed to load settings', error);
  }

  return <VendorStatusScreen status="pending" email={context.user.email} supportPhone={supportPhone} />;
}
