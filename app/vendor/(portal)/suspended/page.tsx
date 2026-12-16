import { redirect } from 'next/navigation';
import { VendorStatusScreen } from '@/components/auth/vendor-status-screen';
import { getCurrentVendor, logAuthRedirect } from '@/lib/auth';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { vendorHomePath } from '@/lib/vendor-access';

export const metadata = { title: 'Account suspended' };
export const dynamic = 'force-dynamic';

export default async function VendorSuspendedPage() {
  const context = await getCurrentVendor();
  if (!context) {
    logAuthRedirect('vendor_status_missing', { status: 'suspended' });
    redirect('/vendor/login');
  }

  const status = context.vendor.approval_status;
  if (status !== 'suspended') redirect(vendorHomePath(status));

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch (error) {
    console.error('[vendor/suspended] failed to load settings', error);
  }

  return <VendorStatusScreen status="suspended" email={context.user.email} supportPhone={supportPhone} />;
}
