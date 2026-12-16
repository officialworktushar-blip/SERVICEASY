import { redirect } from 'next/navigation';

export default function AdminRespondersRedirect() {
  redirect('/admin/vendors');
}
