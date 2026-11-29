import { ResponderPlaceholder } from '@/components/responder/responder-placeholder';
import { requireResponder } from '@/lib/auth';

export const metadata = { title: 'Responder home' };

export default async function ResponderHomePage() {
  const context = await requireResponder();
  return (
    <ResponderPlaceholder
      title={`Welcome, ${context.profile.full_name || 'Responder'}`}
      description="Your available trips and dispatch updates will appear here."
    />
  );
}
