import type { SupabaseClient } from '@supabase/supabase-js';
import { errorFieldValue } from '@/lib/error-fields';
import { allowedDocumentMimeTypes, maxDocumentFileSize } from '@/lib/responder-documents';
import type { Database } from '@/lib/supabase/types';

export type VendorUpload = {
  file: Blob;
  fileName: string;
};

export type VendorUploadValidation =
  | { ok: true; upload: VendorUpload; extension: string }
  | { ok: false; message: string };

type AdminClient = SupabaseClient<Database>;

export function vendorUploadFromForm(
  formData: FormData,
  fileKey: string,
  fileNameKey: string
): VendorUpload | null {
  const entry = formData.get(fileKey);
  if (!(entry instanceof Blob)) return null;
  const name = String(formData.get(fileNameKey) || '').trim().slice(0, 200);
  return {
    file: entry,
    fileName: name || `${fileKey}.pdf`
  };
}

export function validateVendorUpload(upload: VendorUpload | null): VendorUploadValidation {
  if (!upload) return { ok: false, message: 'Choose a file to upload.' };
  if (!allowedDocumentMimeTypes.includes(upload.file.type)) {
    return { ok: false, message: 'Upload a PDF, JPEG, PNG or WebP file.' };
  }
  if (upload.file.size > maxDocumentFileSize) {
    return { ok: false, message: 'Files must be 5 MB or smaller.' };
  }

  const extension = (() => {
    switch (upload.file.type) {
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
  })();

  if (!extension) return { ok: false, message: 'The file type is not supported.' };
  return { ok: true, upload, extension };
}

function logUploadError(step: string, path: string, error: unknown) {
  console.error(`[vendor/storage] ${step}`, {
    bucket: 'responder-documents',
    path,
    message: error instanceof Error ? error.message : String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    statusCode: errorFieldValue(error, 'statusCode'),
    name: errorFieldValue(error, 'name')
  });
}

export async function uploadVendorFile(
  admin: AdminClient,
  path: string,
  upload: VendorUpload
): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  const { error } = await admin.storage
    .from('responder-documents')
    .upload(path, upload.file, {
      contentType: upload.file.type,
      upsert: false
    });

  if (error) {
    logUploadError('upload failed', path, error);
    return { ok: false, message: 'Could not upload the file. Please try again.' };
  }
  return { ok: true, path };
}

export async function removeVendorFiles(admin: AdminClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await admin.storage.from('responder-documents').remove(paths);
  if (error) logUploadError('remove failed', paths.join(', '), error);
}
