import type { Metadata } from 'next';
import { HospitalsDirectory } from '@/components/shared/hospitals-directory';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { loadPublicHospitals } from '@/lib/hospitals';
import { createClient } from '@/lib/supabase/server';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Hospitals',
  description: 'Find hospitals and emergency centres on the map before you book an ambulance.'
};

export default async function HospitalsPage() {
  const supabase = createClient();
  const { hospitals, error } = await loadPublicHospitals(supabase);

  if (error) {
    console.error('Public hospitals page: both RPC and table fallback failed', error);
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
      <HospitalsDirectory hospitals={hospitals} />
    </div>
  );
}
