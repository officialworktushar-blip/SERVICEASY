import { redirect } from 'next/navigation';
import { VendorRequestsListener } from '@/components/vendor/vendor-requests';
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
      {context.vendor.approval_status === 'approved' ? (
        <VendorRequestsListener vendorId={context.vendor.id} />
      ) : null}
      {children}
    </VendorShell>
  );
}
