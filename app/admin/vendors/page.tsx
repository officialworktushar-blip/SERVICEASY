import { z } from 'zod';
import {
  VendorsManager,
  type VendorListItem
} from '@/components/admin/vendors-manager';
import { requireAdmin } from '@/lib/auth';
import { approvalStatusValues } from '@/lib/enums';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  hasRequiredVendorDocuments,
  parseVendorDocuments,
  vendorDocumentTypes
} from '@/lib/vendor-documents';

export const metadata = { title: 'Vendors' };
export const dynamic = 'force-dynamic';

const vendorTabValues = ['all', ...approvalStatusValues] as const;
const statusSchema = z.enum(vendorTabValues);

function errorText(error: { message?: string; code?: string } | null) {
  if (!error) return null;
  return [error.code, error.message].filter(Boolean).join(': ') || 'Unknown Supabase error.';
}

export default async function AdminVendorsPage({
  searchParams
}: {
  searchParams?: { status?: string | string[] };
}) {
  const rawStatus = Array.isArray(searchParams?.status) ? searchParams.status[0] : searchParams?.status;
  const statusResult = statusSchema.safeParse(rawStatus);
  const initialStatus = statusResult.success ? statusResult.data : 'all';
  await requireAdmin();
  const admin = createAdminClient();

  const vendorsResult = await admin
    .from('vendors')
    .select(
      'id, profile_id, business_name, owner_name, phone, email, city, documents, approval_status, created_at'
    )
    .order('created_at', { ascending: false });

  if (vendorsResult.error) {
    console.error('[admin/vendors] failed to load vendors', vendorsResult.error);
    return <VendorsManager vendors={[]} error={errorText(vendorsResult.error)} />;
  }

  const rows = vendorsResult.data ?? [];
  const vendorIds = rows.map((row) => row.id);
  const profileIds = [...new Set(rows.map((row) => row.profile_id))];

  const [profilesResult, ambulancesResult] = await Promise.all([
    profileIds.length
      ? admin.from('profiles').select('id, full_name, phone').in('id', profileIds)
      : Promise.resolve({ data: [], error: null }),
    vendorIds.length
      ? admin.from('ambulances').select('id, vendor_id').in('vendor_id', vendorIds)
      : Promise.resolve({ data: [], error: null })
  ]);

  // The vendors list itself is the core query; profiles, ambulance counts and
  // auth emails are extras. A failed extra degrades to a warning, not a
  // full-page error.
  const sectionWarnings: string[] = [];
  if (profilesResult.error) {
    console.error('[admin/vendors] failed to load profiles', {
      step: 'profiles.select',
      message: profilesResult.error.message,
      code: profilesResult.error.code,
      details: profilesResult.error.details,
      hint: profilesResult.error.hint
    });
    sectionWarnings.push('profiles.select');
  }
  if (ambulancesResult.error) {
    console.error('[admin/vendors] failed to load ambulances', {
      step: 'ambulances.select',
      message: ambulancesResult.error.message,
      code: ambulancesResult.error.code,
      details: ambulancesResult.error.details,
      hint: ambulancesResult.error.hint
    });
    sectionWarnings.push('ambulances.select');
  }
  const warning =
    sectionWarnings.length > 0
      ? `Some sections could not be loaded: ${sectionWarnings.join(', ')}. Check Vercel Logs for details.`
      : null;

  const ambulanceCounts = new Map<string, number>();
  for (const row of ambulancesResult.data ?? []) {
    if (!row.vendor_id) continue;
    ambulanceCounts.set(row.vendor_id, (ambulanceCounts.get(row.vendor_id) ?? 0) + 1);
  }

  const profileMap = new Map((profilesResult.data ?? []).map((row) => [row.id, row]));
  const emailEntries = await Promise.all(
    profileIds.map(async (id) => {
      const { data, error } = await admin.auth.admin.getUserById(id);
      if (error) console.error('[admin/vendors] failed to load auth user', { userId: id, error });
      return [id, data.user?.email ?? null] as const;
    })
  );
  const emailMap = new Map<string, string | null>(emailEntries);

  const vendors: VendorListItem[] = rows.map((row) => {
    const profile = profileMap.get(row.profile_id);
    const documents = parseVendorDocuments(row.documents);
    const uploadedCount = vendorDocumentTypes.filter((type) => documents[type]).length;
    return {
      id: row.id,
      businessName: row.business_name,
      ownerName: row.owner_name || profile?.full_name?.trim() || 'Not provided',
      phone: row.phone || profile?.phone?.trim() || null,
      email: row.email ?? emailMap.get(row.profile_id) ?? null,
      city: row.city,
      ambulanceCount: ambulanceCounts.get(row.id) ?? 0,
      approvalStatus: row.approval_status,
      docsComplete: hasRequiredVendorDocuments(documents),
      documentsUploaded: uploadedCount,
      registeredAt: row.created_at
    };
  });

  return (
    <VendorsManager
      vendors={vendors}
      initialStatus={initialStatus}
      warning={warning}
    />
  );
}
