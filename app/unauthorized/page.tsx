import Link from 'next/link';
import { Button } from '@/components/ui/button';

export const metadata = { title: 'Not authorized' };

export default function UnauthorizedPage() {
  return (
    <div className="container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-emergency">403</p>
      <h1 className="mt-3 text-3xl font-bold">Not authorized</h1>
      <p className="mt-2 max-w-md text-sm text-navy-400">
        Your account does not have access to this area. Contact support if you think this is a mistake.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Back to home</Link>
      </Button>
    </div>
  );
}
