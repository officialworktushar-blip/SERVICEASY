import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import {
  ResponderDetail,
  type ResponderDetailData,
  type ResponderDocumentView
} from '@/components/admin/responder-detail';
import { requireAdmin } from '@/lib/auth';
import { approvalStatusValues } from '@/lib/enums';
import {
  parseResponderDocuments,
  responderDocumentLabels,
  responderDocumentTypes
} from '@/lib/responder-documents';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Responder detail' };

const uuidSchema = z.string().uuid();
const responderTabValues = ['all', ...approvalStatusValues] as const;
const statusTabSchema = z.enum(responderTabValues);

export default async function AdminResponderDetailPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  const idResult = uuidSchema.safeParse(params.id);
  if (!idResult.success) {
    const tab = statusTabSchema.safeParse(params.id);
    redirect(tab.success && tab.data !== 'all' ? `/admin/responders?status=${tab.data}` : '/admin/responders');
  }

  const id = idResult.data;
  const supabase = createClient();
  const { data: responder, error: responderError } = await supabase.from('responders').select('*').eq('id', id).maybeSingle();
  if (responderError) {
    console.error('[admin/responders/[id]] failed to load responder', { id, error: responderError });
    notFound();
  }
  if (!responder) notFound();

  const [profileResult, categoryResult, tripsResult] = await Promise.all([
    supabase.from('profiles').select('id, full_name, phone').eq('id', responder.profile_id).maybeSingle(),
    responder.category_id
      ? supabase.from('ambulance_categories').select('id, name').eq('id', responder.category_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('bookings')
      .select('id, status, created_at, pickup_address, distance_km, estimated_fare')
      .eq('assigned_responder_id', id)
      .order('created_at', { ascending: false })
      .limit(50)
  ]);
  if (profileResult.error) console.error('[admin/responders/[id]] failed to load profile', profileResult.error);
  if (categoryResult.error) console.error('[admin/responders/[id]] failed to load category', categoryResult.error);
  if (tripsResult.error) console.error('[admin/responders/[id]] failed to load trips', tripsResult.error);

  const profile = profileResult.data;
  const category = categoryResult.data;
  const tripRows = tripsResult.data;

  const documents = parseResponderDocuments(responder.documents);
  const documentViews: ResponderDocumentView[] = [];

  for (const type of responderDocumentTypes) {
    const meta = documents[type];
    if (!meta) {
      documentViews.push({
        type,
        status: 'pending',
        fileName: `${responderDocumentLabels[type]} not uploaded`,
        uploadedAt: '',
        uploaded: false,
        url: null
      });
      continue;
    }

    const { data: signed, error: signedError } = await supabase.storage
      .from('responder-documents')
      .createSignedUrl(meta.path, 60 * 60);
    if (signedError) console.error('[admin/responders/[id]] failed to sign document', { id, type, error: signedError });

    documentViews.push({
      type,
      status: meta.status,
      fileName: meta.fileName,
      uploadedAt: meta.uploadedAt,
      uploaded: true,
      reason: meta.reason,
      url: signed?.signedUrl ?? null
    });
  }

  const data: ResponderDetailData = {
    id: responder.id,
    fullName: profile?.full_name || 'Responder',
    phone: profile?.phone ?? null,
    email: null,
    vehicleNumber: responder.vehicle_number,
    licenseNo: responder.license_no,
    categoryName: category?.name ?? null,
    approvalStatus: responder.approval_status,
    currentStatus: responder.status,
    lastSeenAt: responder.last_seen_at,
    rejectionReason: responder.rejection_reason ?? null,
    documents: documentViews,
    trips: (tripRows ?? []).map((trip) => ({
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
