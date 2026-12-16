import { AdminLiveMap, type LiveMapData } from '@/components/admin/live-map';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Live Map' };
export const dynamic = 'force-dynamic';

export default async function AdminLiveMapPage() {
  await requireAdmin();
  const supabase = createClient();

  const [
    { data: ambulanceRows },
    { data: vendorRows },
    { data: categoryRows },
    { data: locationRows },
    { data: hospitalRows },
    { data: bookingRows }
  ] = await Promise.all([
    supabase
      .from('ambulances')
      .select(
        'id, vehicle_number, model, availability, category_id, vendor_id, driver_name, verification_status, is_active'
      )
      .order('created_at', { ascending: false }),
    supabase.from('vendors').select('id, business_name'),
    supabase.from('ambulance_categories').select('id, name'),
    supabase
      .from('ambulance_locations')
      .select('ambulance_id, lat, lng, heading, speed, updated_at'),
    supabase
      .from('hospitals')
      .select('id, name, address, type, emergency_available, lat, lng')
      .eq('is_active', true),
    supabase
      .from('bookings')
      .select('id, tracking_token, status, category_id, assigned_ambulance_id, pickup_address, customer_name')
      .in('status', ['searching', 'accepted', 'on_the_way', 'arrived', 'picked_up'])
  ]);

  const data: LiveMapData = {
    ambulances: (ambulanceRows ?? []).map((row) => ({
      id: row.id,
      vehicle_number: row.vehicle_number,
      model: row.model,
      availability: row.availability,
      category_id: row.category_id,
      vendor_id: row.vendor_id,
      driver_name: row.driver_name,
      verification_status: row.verification_status,
      is_active: row.is_active
    })),
    vendors: (vendorRows ?? []).map((row) => ({ id: row.id, business_name: row.business_name })),
    categories: (categoryRows ?? []).map((row) => ({ id: row.id, name: row.name })),
    locations: (locationRows ?? []).map((row) => ({
      ambulance_id: row.ambulance_id,
      lat: row.lat,
      lng: row.lng,
      heading: row.heading,
      speed: row.speed,
      updated_at: row.updated_at
    })),
    hospitals: (hospitalRows ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      address: row.address,
      type: row.type,
      emergency_available: row.emergency_available,
      lat: row.lat,
      lng: row.lng
    })),
    bookings: (bookingRows ?? []).map((row) => ({
      id: row.id,
      tracking_token: row.tracking_token,
      status: row.status,
      category_id: row.category_id,
      assigned_ambulance_id: row.assigned_ambulance_id,
      pickup_address: row.pickup_address,
      customer_name: row.customer_name
    }))
  };

  return <AdminLiveMap data={data} serverNow={Date.now()} />;
}
