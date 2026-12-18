import {
  AmbulancesManager,
  type CategoryOption,
  type DriverOption,
  type VendorOption
} from '@/components/admin/ambulances-manager';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Ambulances' };
export const dynamic = 'force-dynamic';

type SectionError = {
  message: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
};

function logSectionFailure(step: string, error: SectionError) {
  console.error('[admin/ambulances] failure', {
    step,
    message: error.message,
    code: error.code ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null
  });
}

export default async function AdminAmbulancesPage() {
  await requireAdmin();
  const supabase = createClient();

  const [ambulancesResult, categoriesResult, respondersResult, vendorsResult] = await Promise.all([
    supabase.from('ambulances').select('*').order('vehicle_number', { ascending: true }),
    supabase.from('ambulance_categories').select('id, name').order('sort_order', { ascending: true }),
    supabase
      .from('responders')
      .select('id, profile_id, vehicle_number')
      .eq('approval_status', 'approved')
      .order('vehicle_number', { ascending: true }),
    supabase.from('vendors').select('id, business_name').order('business_name', { ascending: true })
  ]);

  // Only the ambulances list is core; categories, drivers and vendors are
  // extras that degrade to a warning when they fail.
  if (ambulancesResult.error) {
    logSectionFailure('ambulances.select', ambulancesResult.error);
    return (
      <div className="space-y-5">
        <PageHeader
          title="Ambulances"
          description="Manage the fleet, vendor ownership, verification and exact station locations."
        />
        <ErrorState
          title="Could not load ambulances"
          description={`Step: ambulances.select${ambulancesResult.error.code ? `, code ${ambulancesResult.error.code}` : ''}. Check Vercel Logs for the exact error, then retry.`}
        />
      </div>
    );
  }

  const sectionWarnings: string[] = [];
  if (categoriesResult.error) {
    logSectionFailure('ambulance_categories.select', categoriesResult.error);
    sectionWarnings.push('ambulance_categories.select');
  }
  if (respondersResult.error) {
    logSectionFailure('responders.select', respondersResult.error);
    sectionWarnings.push('responders.select');
  }
  if (vendorsResult.error) {
    logSectionFailure('vendors.select', vendorsResult.error);
    sectionWarnings.push('vendors.select');
  }

  const responderRowsList = respondersResult.data ?? [];
  const profileIds = responderRowsList.map((row) => row.profile_id);
  const profilesResult = profileIds.length
    ? await supabase.from('profiles').select('id, full_name, phone').in('id', profileIds)
    : { data: [], error: null };

  if (profilesResult.error) {
    logSectionFailure('profiles.select', profilesResult.error);
    sectionWarnings.push('profiles.select');
  }

  const profileNames = new Map(
    (profilesResult.data ?? []).map((row) => [row.id, row.full_name || row.phone || 'Responder'])
  );

  const categories: CategoryOption[] = (categoriesResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name
  }));
  const drivers: DriverOption[] = responderRowsList.map((row) => ({
    id: row.id,
    label: profileNames.get(row.profile_id) || 'Responder',
    vehicleNumber: row.vehicle_number
  }));
  const vendors: VendorOption[] = (vendorsResult.data ?? []).map((row) => ({
    id: row.id,
    businessName: row.business_name || 'Vendor'
  }));

  return (
    <>
      {sectionWarnings.length > 0 && (
        <Alert variant="emergency" className="mb-5">
          <AlertDescription>
            Some sections could not be loaded: {sectionWarnings.join(', ')}. Check Vercel Logs for
            details.
          </AlertDescription>
        </Alert>
      )}
      <AmbulancesManager
        ambulances={ambulancesResult.data ?? []}
        categories={categories}
        drivers={drivers}
        vendors={vendors}
      />
    </>
  );
}
