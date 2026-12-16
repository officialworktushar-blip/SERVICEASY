import { z } from 'zod';
import type { ApprovalStatus } from '@/lib/enums';
import {
  allowedDocumentMimeTypes,
  documentExtensionForMimeType,
  maxDocumentFileSize
} from '@/lib/responder-documents';
import type { Json } from '@/lib/supabase/types';
import { isRecord } from '@/lib/utils';

export const vendorDocumentTypes = [
  'identity_proof',
  'business_registration',
  'gst_certificate'
] as const;
export type VendorDocumentType = (typeof vendorDocumentTypes)[number];

export const vendorAmbulanceDocumentTypes = ['rc', 'permit'] as const;
export type VendorAmbulanceDocumentType = (typeof vendorAmbulanceDocumentTypes)[number];

export const identityProofSubtypeValues = ['aadhaar', 'pan'] as const;
export type IdentityProofSubtype = (typeof identityProofSubtypeValues)[number];

export const vendorDocumentStatusValues = ['pending', 'verified', 'rejected'] as const;
export type VendorDocumentStatus = (typeof vendorDocumentStatusValues)[number];

export const vendorDocumentLabels: Record<VendorDocumentType, string> = {
  identity_proof: 'Identity Proof',
  business_registration: 'Business Registration',
  gst_certificate: 'GST Certificate'
};

export const vendorAmbulanceDocumentLabels: Record<VendorAmbulanceDocumentType, string> = {
  rc: 'Registration Certificate (RC)',
  permit: 'Permit'
};

export const identityProofSubtypeLabels: Record<IdentityProofSubtype, string> = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card'
};

export type VendorDocumentMeta = {
  path: string;
  fileName: string;
  uploadedAt: string;
  status: VendorDocumentStatus;
  reason?: string;
  subtype?: IdentityProofSubtype;
};

export type VendorLocation = {
  lat: number;
  lng: number;
  address?: string;
};

export type VendorDocuments = Partial<Record<VendorDocumentType, VendorDocumentMeta>> & {
  verification_status?: string;
  location?: VendorLocation;
};

export type VendorAmbulanceDocuments = Partial<Record<VendorAmbulanceDocumentType, VendorDocumentMeta>>;

export const allowedVendorDocumentMimeTypes = allowedDocumentMimeTypes;
export const maxVendorDocumentFileSize = maxDocumentFileSize;

const vendorDocumentMetaSchema = z
  .object({
    path: z.string().min(1),
    fileName: z.string().optional(),
    file_name: z.string().optional(),
    uploadedAt: z.string().optional(),
    uploaded_at: z.string().optional(),
    status: z.enum(vendorDocumentStatusValues).optional().default('pending'),
    reason: z.string().optional(),
    subtype: z.enum(identityProofSubtypeValues).optional()
  })
  .passthrough();

const vendorLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().max(300).optional()
});

const vendorDocumentsSchema = z
  .object({
    identity_proof: vendorDocumentMetaSchema.optional(),
    business_registration: vendorDocumentMetaSchema.optional(),
    gst_certificate: vendorDocumentMetaSchema.optional(),
    id: vendorDocumentMetaSchema.optional(),
    identity: vendorDocumentMetaSchema.optional(),
    business: vendorDocumentMetaSchema.optional(),
    gst: vendorDocumentMetaSchema.optional(),
    registration: vendorDocumentMetaSchema.optional(),
    verification_status: z.string().optional(),
    location: vendorLocationSchema.optional()
  })
  .passthrough();

const vendorAmbulanceDocumentsSchema = z
  .object({
    rc: vendorDocumentMetaSchema.optional(),
    permit: vendorDocumentMetaSchema.optional(),
    registration_certificate: vendorDocumentMetaSchema.optional()
  })
  .passthrough();

function normalizeMeta(Value: z.infer<typeof vendorDocumentMetaSchema>, type: string): VendorDocumentMeta {
  const fileNameValue = Value.fileName ?? Value.file_name;
  const uploadedAtValue = Value.uploadedAt ?? Value.uploaded_at;
  const meta: VendorDocumentMeta = {
    path: Value.path,
    fileName:
      typeof fileNameValue === 'string' && fileNameValue.length > 0
        ? fileNameValue
        : Value.path.split('/').pop() || type,
    uploadedAt: typeof uploadedAtValue === 'string' ? uploadedAtValue : '',
    status: Value.status
  };
  if (Value.reason) meta.reason = Value.reason;
  if (Value.subtype) meta.subtype = Value.subtype;
  return meta;
}

function firstMeta(...values: unknown[]): VendorDocumentMeta | null {
  for (const value of values) {
    const parsed = vendorDocumentMetaSchema.safeParse(value);
    if (parsed.success) return normalizeMeta(parsed.data, 'document');
  }
  return null;
}

export function vendorDocumentExtensionForMimeType(mimeType: string): string | null {
  return documentExtensionForMimeType(mimeType);
}

export function vendorDocumentPath(
  profileId: string,
  type: VendorDocumentType,
  extension: string
): string {
  return `${profileId}/vendor-${type}-${Date.now()}.${extension}`;
}

export function vendorAmbulanceDocumentPath(
  profileId: string,
  type: VendorAmbulanceDocumentType,
  extension: string
): string {
  return `${profileId}/vendor-ambulance-${type}-${Date.now()}.${extension}`;
}

export function hasRequiredVendorDocuments(documents: VendorDocuments): boolean {
  return Boolean(documents.identity_proof);
}

export function cleanVendorDocumentMeta(meta: VendorDocumentMeta): VendorDocumentMeta {
  const cleaned: VendorDocumentMeta = { ...meta };
  if (!cleaned.reason) delete cleaned.reason;
  if (!cleaned.subtype) delete cleaned.subtype;
  return cleaned;
}

export function parseVendorDocuments(value: Json | null | undefined): VendorDocuments {
  if (!isRecord(value)) return {};
  const parsed = vendorDocumentsSchema.safeParse(value);
  if (!parsed.success) return {};

  const raw = parsed.data;
  const result: VendorDocuments = {};
  if (raw.verification_status) result.verification_status = raw.verification_status;
  if (raw.location) {
    const location: VendorLocation = {
      lat: raw.location.lat,
      lng: raw.location.lng
    };
    if (raw.location.address) location.address = raw.location.address;
    result.location = location;
  }

  const candidates: Record<VendorDocumentType, unknown[]> = {
    identity_proof: [raw.identity_proof, raw.id, raw.identity],
    business_registration: [raw.business_registration, raw.registration, raw.business],
    gst_certificate: [raw.gst_certificate, raw.gst]
  };

  for (const type of vendorDocumentTypes) {
    const meta = firstMeta(...candidates[type]);
    if (meta) result[type] = meta;
  }

  return result;
}

export function parseVendorAmbulanceDocuments(
  value: Json | null | undefined
): VendorAmbulanceDocuments {
  if (!isRecord(value)) return {};
  const parsed = vendorAmbulanceDocumentsSchema.safeParse(value);
  if (!parsed.success) return {};

  const result: VendorAmbulanceDocuments = {};
  const rc = firstMeta(parsed.data.rc, parsed.data.registration_certificate);
  const permit = firstMeta(parsed.data.permit);
  if (rc) result.rc = rc;
  if (permit) result.permit = permit;
  return result;
}

export function approvalStatusLabel(status: ApprovalStatus | null | undefined): string {
  switch (status ?? 'pending') {
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
    case 'suspended':
      return 'Suspended';
    default:
      return 'Pending';
  }
}
