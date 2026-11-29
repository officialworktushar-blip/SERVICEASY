import { AdminPlaceholder } from '@/components/admin/admin-placeholder';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Responders' };

export default async function AdminRespondersPage() {
  await requireAdmin();
  return (
    <AdminPlaceholder
      title="Responders"
      description="Approve new applications and manage responder availability."
    />
  );
}
