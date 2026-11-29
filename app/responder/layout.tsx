import { ResponderShell } from '@/components/responder/responder-shell';
import { getCurrentUser } from '@/lib/auth';

export default async function ResponderLayout({ children }: { children: React.ReactNode }) {
  const context = await getCurrentUser();

  return (
    <ResponderShell userLabel={context?.profile.full_name || 'Responder'}>
      {children}
    </ResponderShell>
  );
}
