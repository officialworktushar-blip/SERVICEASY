import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Audit Log' };

export default async function AdminAuditLogPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Audit Log"
      description="Review admin actions recorded through logAdminAction()."
    />
  );
}
