import { z } from 'zod';
import {
  RespondersManager,
  type ResponderListItem
} from '@/components/admin/responders-manager';
import { requireAdmin } from '@/lib/auth';
import { parseResponderDocuments, responderDocumentTypes } from '@/lib/responder-documents';
import { approvalStatusValues } from '@/lib/enums';
import { createAdminClient } from '@/lib/supabase/admin';

export const metadata = { title: 'Responders' };
export const dynamic = 'force-dynamic';

const responderTabValues = ['all', ...approvalStatusValues] as const;
const statusSchema = z.enum(responderTabValues);

function errorText(error: { message?: string; code?: string } | null) {
  if (!error) return null;
  return [error.code, error.message].filter(Boolean).join(': ') || 'Unknown Supabase error.';
}

export default async function AdminRespondersPage({
  searchParams
}: {
  searchParams?: { status?: string | string[] };
}) {
  const rawStatus = Array.isArray(searchParams?.status) ? searchParams.status[0] : searchParams?.status;
  const statusResult = statusSchema.safeParse(rawStatus);
  const initialStatus = statusResult.success ? statusResult.data : 'all';
  await requireAdmin();
  const admin = createAdminClient();

  const [respondersResult, categoriesResult] = await Promise.all([
    admin
      .from('responders')
      .select(
        'id, profile_id, approval_status, status, vehicle_number, category_id, documents, last_seen_at, created_at'
      )
      .order('created_at', { ascending: false }),
    admin.from('ambulance_categories').select('id, name')
  ]);

  if (respondersResult.error) {
    console.error('[admin/responders] failed to load responders', respondersResult.error);
    return <RespondersManager responders={[]} error={errorText(respondersResult.error)} />;
  }
  if (categoriesResult.error) {
    console.error('[admin/responders] failed to load ambulance categories', categoriesResult.error);
    return <RespondersManager responders={[]} error={errorText(categoriesResult.error)} />;
  }

  const rows = respondersResult.data ?? [];
  const profileIds = [...new Set(rows.map((row) => row.profile_id))];
  const profilesResult = profileIds.length
    ? await admin.from('profiles').select('id, full_name, phone').in('id', profileIds)
    : null;

  if (profilesResult?.error) {
    console.error('[admin/responders] failed to load profiles', profilesResult.error);
    return <RespondersManager responders={[]} error={errorText(profilesResult.error)} />;
  }

  const categoryMap = new Map((categoriesResult.data ?? []).map((row) => [row.id, row.name]));
  const profileMap = new Map((profilesResult?.data ?? []).map((row) => [row.id, row]));
  const emailEntries = await Promise.all(
    profileIds.map(async (id) => {
      const { data, error } = await admin.auth.admin.getUserById(id);
      if (error) console.error('[admin/responders] failed to load auth user', { userId: id, error });
      return [id, data.user?.email ?? null] as const;
    })
  );
  const emailMap = new Map<string, string | null>(emailEntries);

  const responders: ResponderListItem[] = rows.map((row) => {
    const profile = profileMap.get(row.profile_id);
    const documents = parseResponderDocuments(row.documents);
    return {
      id: row.id,
      fullName: profile?.full_name?.trim() || 'Not provided',
      email: emailMap.get(row.profile_id) ?? null,
      phone: profile?.phone?.trim() || null,
      vehicleNumber: row.vehicle_number,
      categoryName: row.category_id ? categoryMap.get(row.category_id) ?? null : null,
      approvalStatus: row.approval_status,
      status: row.status,
      registeredAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      documentCount: responderDocumentTypes.filter((type) => Boolean(documents[type])).length
    };
  });

  return <RespondersManager responders={responders} initialStatus={initialStatus} />;
}
