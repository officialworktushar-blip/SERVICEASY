import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Categories' };

export default async function AdminCategoriesPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Categories"
      description="Configure ambulance types, pricing and enquiry-only services."
    />
  );
}
