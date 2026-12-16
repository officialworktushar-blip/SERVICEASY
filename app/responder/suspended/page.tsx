import { redirect } from 'next/navigation';

export const metadata = { title: 'Driver home' };

export default function ResponderSuspendedRedirectPage() {
  redirect('/responder');
}
