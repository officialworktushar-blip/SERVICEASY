import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ResponderDetail,
  type ResponderDetailData,
  type ResponderDocumentView
} from '@/components/admin/responder-detail';
import { requireAdmin } from '@/lib/auth';
import {
  parseResponderDocuments,
  responderDocumentLabels,
  responderDocumentTypes
} from '@/lib/responder-documents';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Responder detail' };

export default async function AdminResponderDetailPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();

  const supabase = createClient();
  const { data: responder } = await supabase.from('responders').select('*').eq('id', params.id).maybeSingle();
  if (!responder) notFound();

  const [{ data: profile }, { data: category }, { data: tripRows }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, phone').eq('id', responder.profile_id).maybeSingle(),
    responder.category_id
      ? supabase.from('ambulance_categories').select('id, name').eq('id', responder.category_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('bookings')
      .select('id, status, created_at, pickup_address, distance_km, estimated_fare')
      .eq('assigned_responder_id', params.id)
      .order('created_at', { ascending: false })
      .limit(50)
  ]);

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

    const { data: signed } = await supabase.storage
      .from('responder-documents')
      .createSignedUrl(meta.path, 60 * 60);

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
    rejectionReason: documents.rejection_reason ?? null,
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
