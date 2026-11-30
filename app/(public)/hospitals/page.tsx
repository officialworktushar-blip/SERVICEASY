import type { Metadata } from 'next';
import { HospitalsDirectory } from '@/components/shared/hospitals-directory';
import { PageHeader } from '@/components/shared/state';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Hospitals',
  description: 'Find hospitals and emergency centres on the map before you book an ambulance.'
};

export default async function HospitalsPage() {
  const supabase = createClient();
  const { data } = await supabase
    .from('hospitals')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true });

  return (
    <div className="container py-10">
      <PageHeader
        title="Hospitals directory"
        description="Search the active hospital network and view it on the map."
      />
      <HospitalsDirectory hospitals={data ?? []} />
    </div>
  );
}
