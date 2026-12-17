import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getRoleRedirect } from '@/lib/auth';

export const metadata = { title: 'Driver sign in' };

export default async function ResponderLoginPage({
  searchParams
}: {
  searchParams: { next?: string };
}) {
  const context = await getCurrentUser();
  if (context) redirect(getRoleRedirect(context));

  const next = typeof searchParams.next === 'string' ? searchParams.next : undefined;

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Driver sign in</h1>
      <div className="w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Driver sign in</CardTitle>
            <CardDescription>View your assigned ambulance and active trips.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <LoginForm mode="responder" next={next} />
            <p className="text-center text-sm">
              <Link href="/forgot-password?portal=driver" className="font-semibold text-emergency hover:underline">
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
