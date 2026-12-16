import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import {
  ResponderDetail,
  type ResponderDetailData,
  type ResponderDocumentView
} from '@/components/admin/responder-detail';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { getResponderById, logResponderAdminFailure } from '@/lib/admin/responders';
import { approvalStatusValues } from '@/lib/enums';
import {
  countRequiredDocuments,
  isRequiredDocumentType,
  parseResponderDocuments,
  responderDocumentTypes,
  requiredDocumentTypes
} from '@/lib/responder-documents';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

export const metadata: Metadata = { title: 'Responder detail' };
export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();
const responderTabValues = ['all', ...approvalStatusValues] as const;
const statusTabSchema = z.enum(responderTabValues);

function DatabaseErrorCard() {
  return (
    <div className="space-y-5">
      <PageHeader title="Responder detail" description="Review and moderate a responder application." />
      <ErrorState
        title="Could not load responder"
        description="The database could not be reached. Check Vercel Logs for the exact error, then retry."
      />
    </div>
  );
}

export default async function AdminResponderDetailPage({ params }: { params: { id: string } }) {
  const idResult = uuidSchema.safeParse(params.id);
  if (!idResult.success) {
    const tab = statusTabSchema.safeParse(params.id);
    redirect(tab.success && tab.data !== 'all' ? `/admin/responders?status=${tab.data}` : '/admin/responders');
  }

  const id = idResult.data;
  const loaded = await getResponderById(id);
  if (!loaded.ok) {
    if (loaded.reason === 'not_found') notFound();
    return <DatabaseErrorCard />;
  }

  const { responder, profile, email, category, ambulance } = loaded.data;

  let admin: SupabaseClient<Database>;
  try {
    admin = createAdminClient();
  } catch (error) {
    logResponderAdminFailure('admin.createClient', id, error);
    return <DatabaseErrorCard />;
  }

  const tripsBase = admin
    .from('bookings')
    .select('id, status, created_at, pickup_address, distance_km, estimated_fare');

  const tripsQuery = ambulance?.id
    ? tripsBase.or(`assigned_responder_id.eq.${id},assigned_ambulance_id.eq.${ambulance.id}`)
    : tripsBase.eq('assigned_responder_id', id);

  const { data: trips, error: tripsError } = await tripsQuery
    .order('created_at', { ascending: false })
    .limit(50);

  if (tripsError) logResponderAdminFailure('bookings.select', id, tripsError);

  const documents = parseResponderDocuments(responder.documents);
  const documentViews: ResponderDocumentView[] = [];

  for (const type of responderDocumentTypes) {
    const required = isRequiredDocumentType(type);
    const meta = documents[type];
    if (!required && !meta) continue;

    let url: string | null = null;
    if (meta) {
      const { data: signed, error: signedError } = await admin.storage
        .from('responder-documents')
        .createSignedUrl(meta.path, 60 * 60);

      if (signedError) logResponderAdminFailure(`storage.createSignedUrl.${type}`, id, signedError);
      url = signed?.signedUrl ?? null;
    }

    documentViews.push({
      type,
      required,
      subtype: type === 'identity_proof' ? meta?.subtype ?? null : null,
      uploaded: Boolean(meta),
      status: meta?.status ?? 'pending',
      fileName: meta?.fileName ?? '',
      uploadedAt: meta?.uploadedAt ?? '',
      reason: meta?.reason,
      url
    });
  }

  const data: ResponderDetailData = {
    id: responder.id,
    fullName: profile?.full_name?.trim() || 'Responder',
    phone: profile?.phone ?? null,
    email,
    vehicleNumber: responder.vehicle_number || ambulance?.vehicle_number || 'Not provided',
    categoryName: category?.name ?? null,
    licenseNo: responder.license_no,
    approvalStatus: responder.approval_status,
    currentStatus: responder.status,
    lastSeenAt: responder.last_seen_at,
    rejectionReason: responder.rejection_reason,
    stationAddress: ambulance?.station_address ?? null,
    requiredDocsUploaded: countRequiredDocuments(documents),
    requiredDocsTotal: requiredDocumentTypes.length,
    documents: documentViews,
    trips: (trips ?? []).map((trip) => ({
      id: trip.id,
      status: trip.status,
      createdAt: trip.created_at,
      pickupAddress: trip.pickup_address,
      distanceKm: trip.distance_km,
      estimatedFare: trip.estimated_fare
    }))
  };

  return <ResponderDetail data={data} />;
}
