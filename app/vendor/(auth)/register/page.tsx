import Link from 'next/link';
import { redirect } from 'next/navigation';
import { VendorRegisterForm } from '@/components/auth/vendor-register-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser, getRoleRedirect } from '@/lib/auth';

export const metadata = { title: 'Partner registration' };

export default async function VendorRegisterPage() {
  const context = await getCurrentUser();
  if (context) redirect(getRoleRedirect(context));

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Partner registration</h1>
      <div className="w-full max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Become a partner</CardTitle>
            <CardDescription>
              Register your ambulance service, upload verification documents, and manage your fleet
              after admin approval.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <VendorRegisterForm />
            <p className="text-center text-sm text-navy-600">
              Already registered?{' '}
              <Link href="/vendor/login" className="font-semibold text-emergency hover:underline">
                Partner sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
