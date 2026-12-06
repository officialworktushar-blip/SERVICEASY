import type { Metadata } from 'next';
import { HospitalsDirectory } from '@/components/shared/hospitals-directory';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { parsePublicHospitals } from '@/lib/hospitals';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Hospitals',
  description: 'Find hospitals and emergency centres on the map before you book an ambulance.'
};

export default async function HospitalsPage() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('get_public_hospitals');

  if (error) {
    console.error('Public hospitals load failed', error);
    return (
      <div className="container py-10">
        <PageHeader
          title="Hospitals directory"
          description="Search the active hospital network and view it on the map."
        />
        <ErrorState
          title="Hospitals unavailable"
          description="We could not load the hospital directory right now. Please try again later."
        />
      </div>
    );
  }

  return (
    <div className="container py-10">
      <PageHeader
        title="Hospitals directory"
        description="Search the active hospital network and view it on the map."
      />
      <HospitalsDirectory hospitals={parsePublicHospitals(data)} />
    </div>
  );
}
