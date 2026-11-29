import { ResponderPlaceholder } from '@/components/responder/responder-placeholder';
import { requireResponder } from '@/lib/auth';

export const metadata = { title: 'Earnings' };

export default async function ResponderEarningsPage() {
  await requireResponder();
  return (
    <ResponderPlaceholder
      title="Earnings"
      description="Your completed trip earnings and payouts will appear here."
    />
  );
}
