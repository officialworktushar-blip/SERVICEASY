import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import {
  VendorDetail,
  type VendorDetailData,
  type VendorDocumentView
} from '@/components/admin/vendor-detail';
import { ErrorState, PageHeader } from '@/components/shared/state';
import { getVendorById, logVendorAdminFailure } from '@/lib/admin/vendors';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  hasRequiredVendorDocuments,
  parseVendorDocuments,
  vendorDocumentTypes,
  type VendorDocumentStatus
} from '@/lib/vendor-documents';

export const metadata: Metadata = { title: 'Vendor detail' };
export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();

function DatabaseErrorCard() {
  return (
    <div className="space-y-5">
      <PageHeader title="Vendor detail" description="Review and moderate a vendor application." />
      <ErrorState
        title="Could not load vendor"
        description="The database could not be reached. Check Vercel Logs for the exact error, then retry."
      />
    </div>
  );
}

export default async function AdminVendorDetailPage({ params }: { params: { id: string } }) {
  const idResult = uuidSchema.safeParse(params.id);
  if (!idResult.success) {
    redirect('/admin/vendors');
  }

  const id = idResult.data;
  const loaded = await getVendorById(id);
  if (!loaded.ok) {
    if (loaded.reason === 'not_found') notFound();
    return <DatabaseErrorCard />;
  }

  const { vendor, profile, email, ambulances } = loaded.data;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    logVendorAdminFailure('admin.createClient', id, error);
    return <DatabaseErrorCard />;
  }

  const categoryIds = [
    ...new Set(ambulances.map((row) => row.category_id).filter((value): value is string => Boolean(value)))
  ];
  const bookingIdsBase = admin
    .from('bookings')
    .select('id, tracking_token, status, customer_name, pickup_address, estimated_fare, created_at, completed_at')
    .eq('assigned_vendor_id', id)
    .order('created_at', { ascending: false })
    .limit(50);

  const [categoriesResult, bookingsResult] = await Promise.all([
    categoryIds.length
      ? admin.from('ambulance_categories').select('id, name').in('id', categoryIds)
      : Promise.resolve({ data: [], error: null }),
    bookingIdsBase
  ]);

  if (categoriesResult.error) {
    console.error('[admin/vendors/[id]] failed to load categories', {
      id,
      message: categoriesResult.error.message,
      code: categoriesResult.error.code,
      details: categoriesResult.error.details,
      hint: categoriesResult.error.hint
    });
  }
  if (bookingsResult.error) {
    console.error('[admin/vendors/[id]] failed to load bookings', {
      id,
      message: bookingsResult.error.message,
      code: bookingsResult.error.code,
      details: bookingsResult.error.details,
      hint: bookingsResult.error.hint
    });
  }

  const categoryMap = new Map((categoriesResult.data ?? []).map((row) => [row.id, row.name]));
  const bookings = bookingsResult.data ?? [];
  const bookingIds = bookings.map((row) => row.id);

  const paymentsResult = bookingIds.length
    ? await admin
        .from('payments')
        .select('booking_id, amount, status')
        .in('booking_id', bookingIds)
    : { data: [], error: null };

  if (paymentsResult.error) {
    console.error('[admin/vendors/[id]] failed to load payments', {
      id,
      message: paymentsResult.error.message,
      code: paymentsResult.error.code,
      details: paymentsResult.error.details,
      hint: paymentsResult.error.hint
    });
  }

  const paidStatuses = new Set(['paid', 'partially_refunded', 'refunded']);
  const payments = paymentsResult.data ?? [];
  const totalPaid = payments
    .filter((row) => paidStatuses.has(row.status))
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);

  const documents = parseVendorDocuments(vendor.documents);
  const documentViews: VendorDocumentView[] = [];

  for (const type of vendorDocumentTypes) {
    const required = type === 'identity_proof';
    const meta = documents[type];
    if (!required && !meta) continue;

    let url: string | null = null;
    if (meta) {
      const { data: signed, error: signedError } = await admin.storage
        .from('responder-documents')
        .createSignedUrl(meta.path, 60 * 60);

      if (signedError) logVendorAdminFailure(`storage.createSignedUrl.${type}`, id, signedError);
      url = signed?.signedUrl ?? null;
    }

    const status: VendorDocumentStatus = meta?.status ?? 'pending';
    documentViews.push({
      type,
      required,
      subtype: type === 'identity_proof' ? meta?.subtype ?? null : null,
      uploaded: Boolean(meta),
      status,
      fileName: meta?.fileName ?? '',
      uploadedAt: meta?.uploadedAt ?? '',
      reason: meta?.reason,
      url
    });
  }

  const data: VendorDetailData = {
    id: vendor.id,
    businessName: vendor.business_name,
    ownerName: vendor.owner_name || profile?.full_name?.trim() || 'Not provided',
    phone: vendor.phone || profile?.phone?.trim() || null,
    email,
    city: vendor.city,
    address: vendor.address,
    gstNo: vendor.gst_no,
    approvalStatus: vendor.approval_status,
    rejectionReason: vendor.rejection_reason,
    registeredAt: vendor.created_at,
    requiredDocsUploaded: hasRequiredVendorDocuments(documents) ? 1 : 0,
    requiredDocsTotal: 1,
    documents: documentViews,
    documentsSummary: `${vendorDocumentTypes.filter((type) => documents[type]).length}/${vendorDocumentTypes.length} uploaded`,
    ambulances: ambulances.map((row) => ({
      id: row.id,
      vehicleNumber: row.vehicle_number,
      model: row.model,
      categoryName: row.category_id ? categoryMap.get(row.category_id) ?? null : null,
      availability: row.availability,
      verificationStatus: row.verification_status,
      isActive: row.is_active,
      rejectionReason: row.rejection_reason,
      driverName: row.driver_name
    })),
    bookings: bookings.map((row) => ({
      id: row.id,
      trackingToken: row.tracking_token,
      status: row.status,
      customerName: row.customer_name,
      pickupAddress: row.pickup_address,
      estimatedFare: row.estimated_fare,
      createdAt: row.created_at,
      completedAt: row.completed_at
    })),
    earnings: {
      totalPaid,
      totalBookings: bookings.length,
      completedTrips: bookings.filter((row) => row.status === 'completed').length
    }
  };

  return <VendorDetail data={data} />;
}
