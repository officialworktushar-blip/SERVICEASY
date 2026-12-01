import type { Json } from '@/lib/supabase/types';
import { isRecord } from '@/lib/utils';

export const responderDocumentTypes = [
  'driving_licence',
  'identity_proof',
  'registration_certificate',
  'permit'
] as const;

export type ResponderDocumentType = (typeof responderDocumentTypes)[number];

export const requiredDocumentTypes = ['driving_licence', 'identity_proof'] as const;
export const optionalDocumentTypes = ['registration_certificate', 'permit'] as const;

export type ResponderDocumentStatus = 'pending' | 'verified' | 'rejected';

export const identityProofSubtypeValues = ['aadhaar', 'pan'] as const;
export type IdentityProofSubtype = (typeof identityProofSubtypeValues)[number];

export type ResponderDocumentMeta = {
  path: string;
  fileName: string;
  uploadedAt: string;
  status: ResponderDocumentStatus;
  reason?: string;
  subtype?: IdentityProofSubtype;
};

export type ResponderDocuments = Partial<Record<ResponderDocumentType, ResponderDocumentMeta>> & {
  verification_status?: string;
};

export const responderDocumentLabels: Record<ResponderDocumentType, string> = {
  driving_licence: 'Driving Licence',
  identity_proof: 'Identity Proof',
  registration_certificate: 'Registration Certificate',
  permit: 'Permit'
};

export const identityProofSubtypeLabels: Record<IdentityProofSubtype, string> = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card'
};

export const allowedDocumentMimeTypes: readonly string[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
];

export const maxDocumentFileSize = 5 * 1024 * 1024;

export function documentExtensionForMimeType(mimeType: string): string | null {
  switch (mimeType) {
    case 'application/pdf':
      return 'pdf';
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return null;
  }
}

/**
 * Storage path for a responder document. The first folder MUST be the
 * responder's profile id (profiles.id = responders.profile_id = auth.uid())
 * because the responder_documents_owner_all storage policy keys on auth.uid().
 */
export function documentPath(
  profileId: string,
  type: ResponderDocumentType,
  extension: string
): string {
  return `${profileId}/${type}-${Date.now()}.${extension}`;
}

const allowedPathExtensions = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp']);

export function documentFileExtension(fileName: string): string | null {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = fileName.slice(dot + 1).toLowerCase();
  return allowedPathExtensions.has(ext) ? ext : null;
}

export function isRequiredDocumentType(type: ResponderDocumentType): boolean {
  return requiredDocumentTypes.some((required) => required === type);
}

export function hasAllRequiredDocuments(documents: ResponderDocuments): boolean {
  return requiredDocumentTypes.every((type) => Boolean(documents[type]));
}

export function countRequiredDocuments(documents: ResponderDocuments): number {
  return requiredDocumentTypes.filter((type) => Boolean(documents[type])).length;
}

const legacyTypeMap: Record<string, ResponderDocumentType> = {
  license: 'driving_licence',
  rc: 'registration_certificate',
  permit: 'permit',
  id: 'identity_proof'
};

function documentMetaFromRecord(
  record: Record<string, unknown>,
  type: ResponderDocumentType
): ResponderDocumentMeta | null {
  const path = record.path;
  if (typeof path !== 'string' || path.length === 0) return null;

  const fileNameValue = record.fileName ?? record.file_name;
  const uploadedAtValue = record.uploadedAt ?? record.uploaded_at;
  const subtypeValue = record.subtype;

  return {
    path,
    fileName:
      typeof fileNameValue === 'string' && fileNameValue.length > 0
        ? fileNameValue
        : path.split('/').pop() || responderDocumentLabels[type],
    uploadedAt: typeof uploadedAtValue === 'string' ? uploadedAtValue : '',
    status:
      record.status === 'verified' || record.status === 'rejected' ? record.status : 'pending',
    reason: typeof record.reason === 'string' ? record.reason : undefined,
    subtype:
      subtypeValue === 'aadhaar' || subtypeValue === 'pan' ? subtypeValue : undefined
  };
}

export function parseResponderDocuments(value: Json | null | undefined): ResponderDocuments {
  if (!isRecord(value)) return {};
  const raw = value;
  const result: ResponderDocuments = {};

  if (typeof raw.verification_status === 'string') result.verification_status = raw.verification_status;

  for (const type of responderDocumentTypes) {
    const direct = raw[type];
    if (isRecord(direct)) {
      const meta = documentMetaFromRecord(direct, type);
      if (meta) result[type] = meta;
      continue;
    }

    for (const [legacyKey, legacyType] of Object.entries(legacyTypeMap)) {
      if (legacyType !== type) continue;
      const legacy = raw[legacyKey];
      if (!isRecord(legacy)) continue;
      const meta = documentMetaFromRecord(legacy, type);
      if (meta) result[type] = meta;
    }
  }

  return result;
}

export function cleanDocumentMeta(meta: ResponderDocumentMeta): ResponderDocumentMeta {
  const cleaned: ResponderDocumentMeta = { ...meta };
  if (!cleaned.reason) delete cleaned.reason;
  if (!cleaned.subtype) delete cleaned.subtype;
  return cleaned;
}
