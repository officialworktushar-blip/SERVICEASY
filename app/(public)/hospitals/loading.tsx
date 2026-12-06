import { LoadingState, PageHeader } from '@/components/shared/state';

export default function HospitalsLoading() {
  return (
    <div className="container py-10">
      <PageHeader
        title="Hospitals directory"
        description="Search the active hospital network and view it on the map."
      />
      <LoadingState label="Loading hospitals…" />
    </div>
  );
}
