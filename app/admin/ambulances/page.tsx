import {
  AmbulancesManager,
  type CategoryOption,
  type DriverOption,
  type VendorOption
} from '@/components/admin/ambulances-manager';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Ambulances' };
export const dynamic = 'force-dynamic';

export default async function AdminAmbulancesPage() {
  await requireAdmin();
  const supabase = createClient();

  const [{ data: ambulanceRows }, { data: categoryRows }, { data: responderRows }, { data: vendorRows }] =
    await Promise.all([
      supabase.from('ambulances').select('*').order('vehicle_number', { ascending: true }),
      supabase.from('ambulance_categories').select('id, name').order('sort_order', { ascending: true }),
      supabase
        .from('responders')
        .select('id, profile_id, vehicle_number')
        .eq('approval_status', 'approved')
        .order('vehicle_number', { ascending: true }),
      supabase.from('vendors').select('id, business_name').order('business_name', { ascending: true })
    ]);

  const responderRowsList = responderRows ?? [];
  const profileIds = responderRowsList.map((row) => row.profile_id);
  const { data: profileRows } = profileIds.length
    ? await supabase.from('profiles').select('id, full_name, phone').in('id', profileIds)
    : { data: [] };
  const profileNames = new Map(
    (profileRows ?? []).map((row) => [row.id, row.full_name || row.phone || 'Responder'])
  );

  const categories: CategoryOption[] = (categoryRows ?? []).map((row) => ({ id: row.id, name: row.name }));
  const drivers: DriverOption[] = responderRowsList.map((row) => ({
    id: row.id,
    label: profileNames.get(row.profile_id) || 'Responder',
    vehicleNumber: row.vehicle_number
  }));
  const vendors: VendorOption[] = (vendorRows ?? []).map((row) => ({
    id: row.id,
    businessName: row.business_name || 'Vendor'
  }));

  return (
    <AmbulancesManager
      ambulances={ambulanceRows ?? []}
      categories={categories}
      drivers={drivers}
      vendors={vendors}
    />
  );
}
