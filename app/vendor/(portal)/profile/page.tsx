import type { Metadata } from 'next';
import { VendorProfileForm, type VendorProfileDocumentView } from '@/components/vendor/vendor-profile-form';
import { errorFieldValue } from '@/lib/error-fields';
import { requireVendor } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { defaultVendorLocation } from '@/lib/vendor-location';
import {
  parseVendorDocuments,
  vendorDocumentTypes,
  type IdentityProofSubtype
} from '@/lib/vendor-documents';

export const metadata: Metadata = { title: 'Partner profile' };
export const dynamic = 'force-dynamic';

export default async function VendorProfilePage() {
  const context = await requireVendor();
  const admin = createAdminClient();

  const { data: vendor, error: vendorError } = await admin
    .from('vendors')
    .select(
      'id, business_name, owner_name, phone, email, address, city, gst_no, documents, approval_status'
    )
    .eq('id', context.vendor.id)
    .maybeSingle();

  if (vendorError) {
    console.error('[vendor/profile] failed to load vendor', {
      step: 'vendors.select',
      userId: context.user.id,
      vendorId: context.vendor.id,
      message: vendorError.message,
      code: vendorError.code,
      details: vendorError.details,
      hint: vendorError.hint
    });
    return (
      <div className="rounded-md border border-emergency-100 bg-emergency-50 p-4 text-sm text-emergency-700">
        Could not load your profile. Please try again.
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="rounded-md border border-emergency-100 bg-emergency-50 p-4 text-sm text-emergency-700">
        Vendor profile not found. Please contact support.
      </div>
    );
  }

  const documents = parseVendorDocuments(vendor.documents);
  const documentViews: VendorProfileDocumentView[] = [];

  for (const type of vendorDocumentTypes) {
    const meta = documents[type];
    const subtype: IdentityProofSubtype | null =
      type === 'identity_proof' ? meta?.subtype ?? null : null;

    if (!meta) {
      documentViews.push({
        type,
        required: type === 'identity_proof',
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
      console.error('[vendor/profile] failed to sign document url', {
        step: 'storage.createSignedUrl',
        userId: context.user.id,
        vendorId: vendor.id,
        documentType: type,
        message: signedError.message,
        code: errorFieldValue(signedError, 'code'),
        details: errorFieldValue(signedError, 'details'),
        hint: errorFieldValue(signedError, 'hint')
      });
    }

    documentViews.push({
      type,
      required: type === 'identity_proof',
      subtype,
      uploaded: true,
      status: meta.status,
      fileName: meta.fileName,
      uploadedAt: meta.uploadedAt,
      reason: meta.reason,
      url: signed?.signedUrl ?? null
    });
  }

  const fallbackLocation = defaultVendorLocation(vendor.address || '', vendor.city || '');
  const storedLocation = documents.location;
  const location =
    storedLocation && Number.isFinite(storedLocation.lat) && Number.isFinite(storedLocation.lng)
      ? {
          lat: storedLocation.lat,
          lng: storedLocation.lng,
          address: storedLocation.address || vendor.address || ''
        }
      : {
          lat: fallbackLocation.lat,
          lng: fallbackLocation.lng,
          address: fallbackLocation.address || vendor.address || ''
        };

  return (
    <VendorProfileForm
      email={vendor.email || context.user.email || ''}
      businessName={vendor.business_name}
      ownerName={vendor.owner_name}
      phone={vendor.phone}
      city={vendor.city || ''}
      address={vendor.address || ''}
      gstNo={vendor.gst_no || ''}
      location={location}
      approvalStatus={vendor.approval_status}
      documents={documentViews}
    />
  );
}
