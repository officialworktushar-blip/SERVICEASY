import { ResponderPlaceholder } from '@/components/responder/responder-placeholder';
import { requireResponder } from '@/lib/auth';

export const metadata = { title: 'Trips' };

export default async function ResponderTripsPage() {
  await requireResponder();
  return (
    <ResponderPlaceholder
      title="Trips"
      description="Accepted trips and pickup history will appear here."
    />
  );
}
