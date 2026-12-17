import { ForgotPasswordForm } from '@/app/forgot-password/forgot-password-form';

export const metadata = { title: 'Reset password' };
export const dynamic = 'force-dynamic';

const portals = new Set(['admin', 'vendor', 'driver']);

export default function ForgotPasswordPage({
  searchParams
}: {
  searchParams: { portal?: string };
}) {
  const portal = typeof searchParams.portal === 'string' && portals.has(searchParams.portal)
    ? searchParams.portal
    : undefined;

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Reset password</h1>
      <div className="w-full max-w-md">
        <ForgotPasswordForm portal={portal} />
      </div>
    </div>
  );
}
