import { AdminShell } from '@/components/admin/admin-shell';
import { getCurrentUser } from '@/lib/auth';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const context = await getCurrentUser();

  return (
    <AdminShell
      userLabel={context?.profile.full_name || 'Administrator'}
      userEmail={context?.user.email}
    >
      {children}
    </AdminShell>
  );
}
