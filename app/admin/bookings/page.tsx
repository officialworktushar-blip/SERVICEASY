import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Bookings' };

export default async function AdminBookingsPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Bookings"
      description="Review and manage every ambulance booking."
    />
  );
}
