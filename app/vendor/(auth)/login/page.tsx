import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getRoleRedirect } from '@/lib/auth';

export const metadata = { title: 'Partner sign in' };

export default async function VendorLoginPage({
  searchParams
}: {
  searchParams: { next?: string };
}) {
  const context = await getCurrentUser();
  if (context) redirect(getRoleRedirect(context));

  const next = typeof searchParams.next === 'string' ? searchParams.next : undefined;

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Partner sign in</h1>
      <div className="w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Partner sign in</CardTitle>
            <CardDescription>Manage your ambulance fleet and incoming bookings.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <LoginForm mode="vendor" next={next} />
            <p className="text-center text-sm">
              <Link href="/forgot-password?portal=vendor" className="font-semibold text-emergency hover:underline">
                Forgot password?
              </Link>
            </p>
            <p className="text-center text-sm text-navy-600">
              New here?{' '}
              <Link href="/vendor/register" className="font-semibold text-emergency hover:underline">
                Become a partner
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
