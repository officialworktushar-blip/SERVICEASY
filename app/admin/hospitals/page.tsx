import { HospitalsManager } from '@/components/admin/hospitals-manager';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Hospitals' };

export default async function AdminHospitalsPage() {
  await requireAdmin();
  const supabase = createClient();
  const { data } = await supabase.from('hospitals').select('*').order('name', { ascending: true });

  return <HospitalsManager hospitals={data ?? []} />;
}
