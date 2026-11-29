import {
  RespondersManager,
  type ResponderListItem
} from '@/components/admin/responders-manager';
import { requireAdmin } from '@/lib/auth';
import { parseResponderDocuments, responderDocumentTypes } from '@/lib/responder-documents';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Responders' };

export default async function AdminRespondersPage() {
  await requireAdmin();
  const supabase = createClient();

  const [{ data: responderRows }, { data: categoryRows }] = await Promise.all([
    supabase.from('responders').select('*').order('created_at', { ascending: false }),
    supabase.from('ambulance_categories').select('id, name')
  ]);

  const rows = responderRows ?? [];
  const profileIds = rows.map((row) => row.profile_id);
  const { data: profileRows } = profileIds.length
    ? await supabase.from('profiles').select('id, full_name, phone').in('id', profileIds)
    : { data: [] };

  const profileMap = new Map(
    (profileRows ?? []).map((row) => [row.id, { name: row.full_name || 'Responder', phone: row.phone }])
  );
  const categoryMap = new Map((categoryRows ?? []).map((row) => [row.id, row.name]));

  const responders: ResponderListItem[] = rows.map((row) => {
    const profile = profileMap.get(row.profile_id);
    const documents = parseResponderDocuments(row.documents);
    return {
      id: row.id,
      fullName: profile?.name || 'Responder',
      phone: profile?.phone ?? null,
      vehicleNumber: row.vehicle_number,
      categoryName: row.category_id ? categoryMap.get(row.category_id) ?? null : null,
      approvalStatus: row.approval_status,
      status: row.status,
      lastSeenAt: row.last_seen_at,
      documentCount: responderDocumentTypes.filter((type) => Boolean(documents[type])).length
    };
  });

  return <RespondersManager responders={responders} />;
}
