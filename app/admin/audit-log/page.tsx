import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Audit Log' };

export default async function AdminAuditLogPage() {
  await requireAdmin();
  redirect('/admin/audit');
}
