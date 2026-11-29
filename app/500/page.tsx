import Link from 'next/link';
import { Button } from '@/components/ui/button';

export const metadata = { title: 'Server error' };

export default function ServerErrorPage() {
  return (
    <div className="container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-emergency">500</p>
      <h1 className="mt-3 text-3xl font-bold">We need a moment</h1>
      <p className="mt-2 max-w-md text-sm text-navy-400">
        Something went wrong on our side. Your booking is safe; please try again or call support for urgent help.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild>
          <Link href="/">Back to home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/book/track">Track a booking</Link>
        </Button>
      </div>
    </div>
  );
}
