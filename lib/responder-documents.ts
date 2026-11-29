import type { Json } from '@/lib/supabase/types';

export const responderDocumentTypes = ['license', 'rc', 'permit', 'id'] as const;

export type ResponderDocumentType = (typeof responderDocumentTypes)[number];
export type ResponderDocumentStatus = 'pending' | 'verified' | 'rejected';

export type ResponderDocumentMeta = {
  path: string;
  fileName: string;
  uploadedAt: string;
  status: ResponderDocumentStatus;
  reason?: string;
};

export type ResponderDocuments = Partial<Record<ResponderDocumentType, ResponderDocumentMeta>> & {
  verification_status?: string;
  rejection_reason?: string;
};

export const responderDocumentLabels: Record<ResponderDocumentType, string> = {
  license: 'Driving licence',
  rc: 'Registration certificate',
  permit: 'Permit',
  id: 'Identity proof'
};

export function parseResponderDocuments(value: Json | null | undefined): ResponderDocuments {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const raw = value as Record<string, Json | undefined>;
  const result: ResponderDocuments = {};

  if (typeof raw.verification_status === 'string') result.verification_status = raw.verification_status;
  if (typeof raw.rejection_reason === 'string') result.rejection_reason = raw.rejection_reason;

  for (const type of responderDocumentTypes) {
    const item = raw[type];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, Json | undefined>;
    if (typeof record.path !== 'string') continue;

    result[type] = {
      path: record.path,
      fileName:
        typeof record.fileName === 'string'
          ? record.fileName
          : record.path.split('/').pop() || responderDocumentLabels[type],
      uploadedAt: typeof record.uploadedAt === 'string' ? record.uploadedAt : '',
      status:
        record.status === 'verified' || record.status === 'rejected' ? record.status : 'pending',
      reason: typeof record.reason === 'string' ? record.reason : undefined
    };
  }

  return result;
}

export function cleanDocumentMeta(meta: ResponderDocumentMeta): ResponderDocumentMeta {
  const cleaned: ResponderDocumentMeta = { ...meta };
  if (!cleaned.reason) delete cleaned.reason;
  return cleaned;
}
