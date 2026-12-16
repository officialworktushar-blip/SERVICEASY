import { redirect } from 'next/navigation';
import { VendorStatusScreen } from '@/components/auth/vendor-status-screen';
import { getCurrentVendor, logAuthRedirect } from '@/lib/auth';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { vendorHomePath } from '@/lib/vendor-access';

export const metadata = { title: 'Application not approved' };
export const dynamic = 'force-dynamic';

export default async function VendorRejectedPage() {
  const context = await getCurrentVendor();
  if (!context) {
    logAuthRedirect('vendor_status_missing', { status: 'rejected' });
    redirect('/vendor/login');
  }

  const status = context.vendor.approval_status;
  if (status !== 'rejected') redirect(vendorHomePath(status));

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch (error) {
    console.error('[vendor/rejected] failed to load settings', error);
  }

  return <VendorStatusScreen status="rejected" email={context.user.email} supportPhone={supportPhone} />;
}
