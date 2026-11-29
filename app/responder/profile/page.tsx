import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ResponderProfileForm, type ProfileDocumentView } from '@/components/responder/responder-profile-form';
import { requireRole } from '@/lib/auth';
import { parseResponderDocuments, responderDocumentTypes } from '@/lib/responder-documents';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Profile' };

export default async function ResponderProfilePage() {
  const context = await requireRole('responder');
  const supabase = createClient();

  const { data: responder } = await supabase
    .from('responders')
    .select('*')
    .eq('profile_id', context.user.id)
    .maybeSingle();
  if (!responder) redirect('/responder/pending');

  const { data: category } = responder.category_id
    ? await supabase.from('ambulance_categories').select('id, name').eq('id', responder.category_id).maybeSingle()
    : { data: null };

  const documents = parseResponderDocuments(responder.documents);
  const documentViews: ProfileDocumentView[] = [];

  for (const type of responderDocumentTypes) {
    const meta = documents[type];
    if (!meta) {
      documentViews.push({ type, status: 'pending', fileName: '', uploadedAt: '', url: null });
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
      reason: meta.reason,
      url: signed?.signedUrl ?? null
    });
  }

  return (
    <ResponderProfileForm
      fullName={context.profile.full_name || 'Responder'}
      phone={context.profile.phone || context.user.phone}
      vehicleNumber={responder.vehicle_number}
      licenseNo={responder.license_no}
      categoryName={category?.name ?? null}
      approvalStatus={responder.approval_status}
      currentStatus={responder.status}
      documents={documentViews}
    />
  );
}
