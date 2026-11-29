import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Live Map' };

export default async function AdminLiveMapPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Live Map"
      description="Track available responders and active ambulances in real time."
    />
  );
}
