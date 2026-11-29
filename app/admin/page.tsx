import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Dashboard' };

export default async function AdminDashboardPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Dashboard"
      description="Overview of today's dispatches, bookings and responders."
    />
  );
}
