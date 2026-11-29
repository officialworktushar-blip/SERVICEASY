import { AdminLiveMap, type LiveMapData } from '@/components/admin/live-map';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Live Map' };
export const dynamic = 'force-dynamic';

export default async function AdminLiveMapPage() {
  await requireAdmin();
  const supabase = createClient();

  const [
    { data: responderRows },
    { data: categoryRows },
    { data: locationRows },
    { data: hospitalRows },
    { data: bookingRows }
  ] = await Promise.all([
    supabase
      .from('responders')
      .select('id, profile_id, status, approval_status, vehicle_number, category_id, last_seen_at')
      .order('created_at', { ascending: false }),
    supabase.from('ambulance_categories').select('id, name'),
    supabase
      .from('responder_locations')
      .select('responder_id, lat, lng, heading, speed, updated_at'),
    supabase
      .from('hospitals')
      .select('id, name, address, type, emergency_available, lat, lng')
      .eq('is_active', true),
    supabase
      .from('bookings')
      .select('id, tracking_token, status, category_id, assigned_responder_id, pickup_address, customer_name')
      .in('status', ['searching', 'accepted', 'on_the_way', 'arrived', 'picked_up'])
  ]);

  const responders = responderRows ?? [];
  const profileIds = responders.map((row) => row.profile_id);
  const { data: profileRows } = profileIds.length
    ? await supabase.from('profiles').select('id, full_name, phone').in('id', profileIds)
    : { data: [] };

  const data: LiveMapData = {
    responders: responders.map((row) => ({
      id: row.id,
      profile_id: row.profile_id,
      status: row.status,
      approval_status: row.approval_status,
      vehicle_number: row.vehicle_number,
      category_id: row.category_id,
      last_seen_at: row.last_seen_at
    })),
    profiles: (profileRows ?? []).map((row) => ({
      id: row.id,
      full_name: row.full_name,
      phone: row.phone
    })),
    categories: (categoryRows ?? []).map((row) => ({ id: row.id, name: row.name })),
    locations: (locationRows ?? []).map((row) => ({
      responder_id: row.responder_id,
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
      assigned_responder_id: row.assigned_responder_id,
      pickup_address: row.pickup_address,
      customer_name: row.customer_name
    }))
  };

  return <AdminLiveMap data={data} serverNow={Date.now()} />;
}
