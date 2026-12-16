import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getRoleRedirect } from '@/lib/auth';

export const metadata = { title: 'Sign in' };

export default async function CustomerLoginPage({
  searchParams
}: {
  searchParams: { next?: string };
}) {
  const context = await getCurrentUser();
  if (context) redirect(getRoleRedirect(context));

  const next = typeof searchParams.next === 'string' ? searchParams.next : undefined;

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Customer sign in</h1>
      <div className="w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Welcome back</CardTitle>
            <CardDescription>
              Sign in to your customer account to manage your bookings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <LoginForm mode="customer" next={next} />
            <div className="flex flex-col gap-2 text-center text-sm">
              <p className="text-navy-600">
                Just need a ride?{' '}
                <Link href="/book" className="font-semibold text-emergency hover:underline">
                  Book as a guest
                </Link>
              </p>
              <p className="text-navy-400">
                Vendors:{' '}
                <Link href="/vendor/login" className="font-semibold text-navy hover:underline">
                  Vendor sign in
                </Link>
                {' · '}
                Drivers:{' '}
                <Link href="/responder/login" className="font-semibold text-navy hover:underline">
                  Driver sign in
                </Link>
                {' · '}
                Admin:{' '}
                <Link href="/admin/login" className="font-semibold text-navy hover:underline">
                  Admin sign in
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
