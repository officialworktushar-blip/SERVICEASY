import { redirect } from 'next/navigation';

export const metadata = { title: 'Track a booking' };

export default function BookTrackPage() {
  redirect('/book');
}
