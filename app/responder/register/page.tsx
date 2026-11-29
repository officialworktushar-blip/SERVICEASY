import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ResponderRegisterForm } from '@/components/auth/responder-register-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getRoleRedirect } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Responder registration' };

export default async function ResponderRegisterPage() {
  const context = await getCurrentUser();
  if (context) redirect(getRoleRedirect(context));

  const supabase = createClient();
  const { data: categories } = await supabase
    .from('ambulance_categories')
    .select('id, name')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Responder registration</h1>
      <div className="w-full max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Join as a responder</CardTitle>
            <CardDescription>
              Register your ambulance and details. An administrator will review your application
              before you can accept trips.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ResponderRegisterForm categories={categories ?? []} />
            <p className="text-center text-sm text-navy-600">
              Already registered?{' '}
              <Link href="/responder/login" className="font-semibold text-emergency hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
