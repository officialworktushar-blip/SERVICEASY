import { ResetPasswordForm } from '@/app/auth/reset-password/reset-password-form';

export const metadata = { title: 'Choose a new password' };
export const dynamic = 'force-dynamic';

const portals = new Set(['admin', 'vendor', 'driver']);

export default function ResetPasswordPage({
  searchParams
}: {
  searchParams: { portal?: string };
}) {
  const portal = typeof searchParams.portal === 'string' && portals.has(searchParams.portal)
    ? searchParams.portal
    : undefined;

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-12">
      <h1 className="sr-only">Choose a new password</h1>
      <div className="w-full max-w-md">
        <ResetPasswordForm portal={portal} />
      </div>
    </div>
  );
}
