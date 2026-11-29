import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Ambulances' };

export default async function AdminAmbulancesPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Ambulances"
      description="Manage the fleet, vehicle numbers and station locations."
    />
  );
}
