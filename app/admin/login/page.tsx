import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getRoleRedirect } from '@/lib/auth';

export const metadata = { title: 'Admin sign in' };

export default async function AdminLoginPage({
  searchParams
}: {
  searchParams: { next?: string };
}) {
  const context = await getCurrentUser();
  if (context?.profile.role === 'admin') redirect('/admin');
  if (context) redirect(getRoleRedirect(context));

  const next = typeof searchParams.next === 'string' ? searchParams.next : undefined;

  return (
    <div className="container flex min-h-[70vh] items-center justify-center bg-surface py-12">
      <h1 className="sr-only">Admin sign in</h1>
      <div className="w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Admin sign in</CardTitle>
            <CardDescription>Manage dispatch, responders, hospitals and payments.</CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm mode="admin" next={next} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
