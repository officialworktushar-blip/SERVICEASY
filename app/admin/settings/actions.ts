'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { logAdminActionSafe as logAdminAction, withAuditWarning } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { getAppSettings, saveAppSettings } from '@/lib/settings';
import { toJson } from '@/lib/utils';
import {
  settingsMutationSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export async function saveSettingsAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = settingsMutationSchema.safeParse({
    bookingFee: Number(formData.get('bookingFee')),
    initialRadiusKm: Number(formData.get('initialRadiusKm')),
    radiusStepKm: Number(formData.get('radiusStepKm')),
    expandEverySeconds: Number(formData.get('expandEverySeconds')),
    maxRadiusKm: Number(formData.get('maxRadiusKm')),
    notifyCount: Number(formData.get('notifyCount')),
    acceptTimeoutSeconds: Number(formData.get('acceptTimeoutSeconds')),
    vendorOfferCount: Number(formData.get('vendorOfferCount')),
    vendorOfferTimeoutSeconds: Number(formData.get('vendorOfferTimeoutSeconds')),
    responderStaleTimeoutSeconds: Number(formData.get('responderStaleTimeoutSeconds')),
    supportPhone: formData.get('supportPhone')
  });

  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const before = await getAppSettings();
  try {
    await saveAppSettings(parsed.data, admin.user.id);
  } catch {
    return { ok: false, error: 'Could not save settings. Please try again.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'update',
    entityType: 'settings',
    changes: toJson({ before, after: parsed.data })
  });

  revalidatePath('/admin/settings');
  revalidatePath('/');
  return { ok: true, message: withAuditWarning('Settings saved.', auditWarning), auditWarning };
}
