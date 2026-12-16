import { redirect } from 'next/navigation';

export const metadata = { title: 'Partner registration' };

export default function ResponderRegisterRedirectPage() {
  redirect('/vendor/register');
}
