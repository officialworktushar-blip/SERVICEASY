import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Hospitals' };

export default async function AdminHospitalsPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Hospitals"
      description="Maintain the hospital directory used during booking."
    />
  );
}
