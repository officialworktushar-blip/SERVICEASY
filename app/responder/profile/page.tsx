import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ResponderProfileForm, type ProfileDocumentView } from '@/components/responder/responder-profile-form';
import { errorFieldValue } from '@/lib/error-fields';
import { requireRole } from '@/lib/auth';
import {
  isRequiredDocumentType,
  parseResponderDocuments,
  responderDocumentTypes,
  type IdentityProofSubtype
} from '@/lib/responder-documents';
import { responderPaths } from '@/lib/responder-access';
import { createAdminClient } from '@/lib/supabase/admin';

export const metadata: Metadata = { title: 'Profile' };
export const dynamic = 'force-dynamic';

function ProfileErrorCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href={responderPaths.pending}>Back to status</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function ResponderProfilePage() {
  const context = await requireRole('responder');
  const admin = createAdminClient();

  const { data: responder, error: responderError } = await admin
    .from('responders')
    .select('id, profile_id, approval_status, status, vehicle_number, category_id, license_no, documents')
    .eq('profile_id', context.user.id)
    .maybeSingle();

  if (responderError) {
    console.error('[responder/profile] failed to load responder', {
      step: 'responders.select',
      userId: context.user.id,
      message: responderError.message,
      code: responderError.code,
      details: responderError.details,
      hint: responderError.hint
    });
    return (
      <ProfileErrorCard
        title="Could not load your profile"
        description="We could not reach the database. Please try again in a moment."
      />
    );
  }

  if (!responder) {
    console.error('[responder/profile] no responder row for user', {
      step: 'responders.select',
      userId: context.user.id,
      message: 'Responder not found'
    });
    return (
      <ProfileErrorCard
        title="Responder profile not found"
        description="Your responder record is missing. Please contact support."
      />
    );
  }

  const { data: category, error: categoryError } = responder.category_id
    ? await admin
        .from('ambulance_categories')
        .select('id, name')
        .eq('id', responder.category_id)
        .maybeSingle()
    : { data: null, error: null };

  if (categoryError) {
    console.error('[responder/profile] failed to load category', {
      step: 'ambulance_categories.select',
      userId: context.user.id,
      responderId: responder.id,
      message: categoryError.message,
      code: categoryError.code,
      details: categoryError.details,
      hint: categoryError.hint
    });
  }

  const documents = parseResponderDocuments(responder.documents);
  const documentViews: ProfileDocumentView[] = [];

  for (const type of responderDocumentTypes) {
    const meta = documents[type];
    const required = isRequiredDocumentType(type);
    const subtype: IdentityProofSubtype | null =
      type === 'identity_proof' ? meta?.subtype ?? null : null;

    if (!meta) {
      documentViews.push({
        type,
        required,
        subtype,
        uploaded: false,
        status: 'pending',
        fileName: '',
        uploadedAt: '',
        url: null
      });
      continue;
    }

    const { data: signed, error: signedError } = await admin.storage
      .from('responder-documents')
      .createSignedUrl(meta.path, 60 * 60);

    if (signedError) {
      console.error('[responder/profile] failed to sign document url', {
        step: 'storage.createSignedUrl',
        userId: context.user.id,
        responderId: responder.id,
        documentType: type,
        message: signedError.message,
        code: errorFieldValue(signedError, 'code'),
        details: errorFieldValue(signedError, 'details'),
        hint: errorFieldValue(signedError, 'hint')
      });
    }

    documentViews.push({
      type,
      required,
      subtype,
      uploaded: true,
      status: meta.status,
      fileName: meta.fileName,
      uploadedAt: meta.uploadedAt,
      reason: meta.reason,
      url: signed?.signedUrl ?? null
    });
  }

  return (
    <ResponderProfileForm
      responderId={responder.id}
      email={context.user.email}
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
