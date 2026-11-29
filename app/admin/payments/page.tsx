import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Payments' };

export default async function AdminPaymentsPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Payments"
      description="Track booking fees, refunds and payment statuses."
    />
  );
}
