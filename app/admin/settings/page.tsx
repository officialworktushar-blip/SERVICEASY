import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Settings' };

export default async function AdminSettingsPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Settings"
      description="Adjust dispatch radii, booking fees and support contact details."
    />
  );
}
