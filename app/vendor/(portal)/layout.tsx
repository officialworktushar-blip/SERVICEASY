import { redirect } from 'next/navigation';
import { VendorShell } from '@/components/vendor/vendor-shell';
import { getCurrentVendor, logAuthRedirect } from '@/lib/auth';

export default async function VendorPortalLayout({ children }: { children: React.ReactNode }) {
  const context = await getCurrentVendor();
  if (!context) {
    logAuthRedirect('vendor_layout_access_denied', { path: 'vendor-portal' });
    redirect('/vendor/login');
  }

  return (
    <VendorShell
      businessName={context.vendor.business_name}
      email={context.user.email}
      approvalStatus={context.vendor.approval_status}
    >
      {children}
    </VendorShell>
  );
}
