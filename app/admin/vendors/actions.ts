'use server';

import { revalidatePath } from 'next/cache';
import { logAdminAction, withAuditWarning } from '@/lib/audit';
import { logVendorAdminFailure } from '@/lib/admin/vendors';
import { resolveAccountByEmail } from '@/lib/admin/resolve-account';
import { requireAdmin } from '@/lib/auth';
import { mapAuthError } from '@/lib/auth/auth-errors';
import { generateTemporaryPassword } from '@/lib/temp-password';
import { errorFieldValue } from '@/lib/error-fields';
import type { ApprovalStatus } from '@/lib/enums';
import {
  cleanVendorDocumentMeta,
  hasRequiredVendorDocuments,
  parseVendorDocuments,
  vendorDocumentTypes,
  type VendorDocumentMeta,
  type VendorDocumentType,
  type VendorDocuments
} from '@/lib/vendor-documents';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/types';
import { isJson, toJson } from '@/lib/utils';
import {
  adminVendorCreateSchema,
  vendorDocumentVerificationSchema,
  vendorIdSchema,
  vendorRejectionSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export type VendorActionResult =
  | { ok: true; message: string; auditWarning?: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type AdminVendorCreateResult =
  | {
      ok: true;
      message: string;
      credentials: { email: string; password: string };
      auditWarning?: boolean;
    }
  | {
      ok: false;
      message: string;
      fieldErrors?: Record<string, string>;
      code?: string;
      vendorId?: string;
    };

export type AdminVendorPasswordResetResult =
  | {
      ok: true;
      message: string;
      credentials: { email: string; password: string };
      auditWarning?: boolean;
    }
  | { ok: false; message: string };

type ModerationAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

const moderationApprovalStatus: Record<ModerationAction, ApprovalStatus> = {
  approve: 'approved',
  reject: 'rejected',
  suspend: 'suspended',
  reactivate: 'approved'
};

function asJson(value: unknown): Json {
  if (!isJson(value)) {
    throw new Error('Value is not JSON-compatible.');
  }
  return value;
}

function revalidateVendor(vendorId: string) {
  revalidatePath('/admin/vendors');
  revalidatePath(`/admin/vendors/${vendorId}`);
  revalidatePath('/vendor/profile');
  revalidatePath('/vendor');
}

function vendorVerificationStatus(documents: VendorDocuments): string {
  const metas = vendorDocumentTypes
    .map((type) => documents[type])
    .filter((meta): meta is VendorDocumentMeta => Boolean(meta));
  if (metas.length === 0) return 'pending';
  if (metas.some((meta) => meta.status === 'rejected')) return 'rejected';
  if (metas.every((meta) => meta.status === 'verified')) return 'verified';
  return 'pending';
}

function validationFailure(
  error: Parameters<typeof zodMessage>[0],
  step: string,
  vendorId: string
): VendorActionResult {
  logVendorAdminFailure(`validation.${step}`, vendorId, error);
  return {
    ok: false,
    error: zodMessage(error),
    fieldErrors: zodFieldErrors(error)
  };
}

async function runModeration({
  vendorId,
  action,
  reason
}: {
  vendorId: string;
  action: ModerationAction;
  reason?: string;
}): Promise<VendorActionResult> {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const { data: vendor, error: vendorError } = await supabase
    .from('vendors')
    .select('id, approval_status, rejection_reason, approved_at, rejected_at, approved_by')
    .eq('id', vendorId)
    .maybeSingle();

  if (vendorError) {
    logVendorAdminFailure('vendors.select', vendorId, vendorError);
    return { ok: false, error: 'Could not load the vendor.' };
  }
  if (!vendor) {
    logVendorAdminFailure('vendors.select', vendorId, new Error('Vendor not found'));
    return { ok: false, error: 'Vendor not found.' };
  }

  if (action === 'approve') {
    const { data: docRow, error: docError } = await supabase
      .from('vendors')
      .select('documents')
      .eq('id', vendorId)
      .maybeSingle();

    if (docError) {
      logVendorAdminFailure('vendors.documents.select', vendorId, docError);
      return { ok: false, error: 'Could not load the vendor documents.' };
    }

    const documents = parseVendorDocuments(docRow?.documents);
    if (!hasRequiredVendorDocuments(documents)) {
      logVendorAdminFailure(
        'vendors.approve.documents',
        vendorId,
        new Error('Identity proof missing before approval')
      );
      return {
        ok: false,
        error: 'Identity Proof (Aadhaar or PAN) must be uploaded before approval.'
      };
    }
  }

  const now = new Date().toISOString();
  const update: Database['public']['Tables']['vendors']['Update'] = {};
  let message: string;

  switch (action) {
    case 'approve':
      update.rejection_reason = null;
      update.approved_at = now;
      update.rejected_at = null;
      update.approved_by = admin.user.id;
      message = 'Vendor approved.';
      break;
    case 'reject':
      update.rejection_reason = reason ?? null;
      update.rejected_at = now;
      update.approved_at = null;
      update.approved_by = null;
      message = 'Vendor rejected.';
      break;
    case 'suspend':
      update.rejection_reason = null;
      update.approved_at = null;
      update.rejected_at = null;
      update.approved_by = null;
      message = 'Vendor suspended.';
      break;
    case 'reactivate':
      update.rejection_reason = null;
      update.approved_at = now;
      update.rejected_at = null;
      update.approved_by = admin.user.id;
      message = 'Vendor reactivated.';
      break;
  }

  update.approval_status = moderationApprovalStatus[action];

  const { data: updated, error: updateError } = await supabase
    .from('vendors')
    .update(update)
    .eq('id', vendorId)
    .select('id')
    .maybeSingle();

  if (updateError) {
    logVendorAdminFailure('vendors.update', vendorId, updateError);
    return { ok: false, error: 'Could not update the vendor.' };
  }
  if (!updated) {
    logVendorAdminFailure('vendors.update', vendorId, new Error('No vendor row was updated'));
    return { ok: false, error: 'Vendor not found or already up to date.' };
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: admin.user.id,
      action,
      entityType: 'vendor',
      entityId: vendorId,
      changes: asJson({
        before: {
          approval_status: vendor.approval_status,
          rejection_reason: vendor.rejection_reason,
          approved_at: vendor.approved_at,
          rejected_at: vendor.rejected_at,
          approved_by: vendor.approved_by
        },
        after: {
          approval_status: update.approval_status,
          rejection_reason: Object.prototype.hasOwnProperty.call(update, 'rejection_reason')
            ? update.rejection_reason
            : vendor.rejection_reason,
          approved_at: Object.prototype.hasOwnProperty.call(update, 'approved_at')
            ? update.approved_at
            : vendor.approved_at,
          rejected_at: Object.prototype.hasOwnProperty.call(update, 'rejected_at')
            ? update.rejected_at
            : vendor.rejected_at,
          approved_by: Object.prototype.hasOwnProperty.call(update, 'approved_by')
            ? update.approved_by
            : vendor.approved_by
        }
      })
    });
  } catch (error) {
    auditWarning = true;
    logVendorAdminFailure('audit_logs.insert', vendorId, error);
  }

  revalidateVendor(vendorId);
  return {
    ok: true,
    message: withAuditWarning(message, auditWarning),
    auditWarning
  };
}

export async function approveVendorAction(vendorId: string): Promise<VendorActionResult> {
  const parsed = vendorIdSchema.safeParse({ vendorId });
  if (!parsed.success) return validationFailure(parsed.error, 'approve', vendorId);
  return runModeration({ vendorId: parsed.data.vendorId, action: 'approve' });
}

export async function rejectVendorAction(
  vendorId: string,
  reason: string
): Promise<VendorActionResult> {
  const parsed = vendorRejectionSchema.safeParse({ vendorId, reason });
  if (!parsed.success) return validationFailure(parsed.error, 'reject', vendorId);
  return runModeration({
    vendorId: parsed.data.vendorId,
    action: 'reject',
    reason: parsed.data.reason
  });
}

export async function suspendVendorAction(vendorId: string): Promise<VendorActionResult> {
  const parsed = vendorIdSchema.safeParse({ vendorId });
  if (!parsed.success) return validationFailure(parsed.error, 'suspend', vendorId);
  return runModeration({ vendorId: parsed.data.vendorId, action: 'suspend' });
}

export async function reactivateVendorAction(vendorId: string): Promise<VendorActionResult> {
  const parsed = vendorIdSchema.safeParse({ vendorId });
  if (!parsed.success) return validationFailure(parsed.error, 'reactivate', vendorId);
  return runModeration({ vendorId: parsed.data.vendorId, action: 'reactivate' });
}

export async function verifyVendorDocumentAction({
  vendorId,
  documentType,
  status,
  reason
}: {
  vendorId: string;
  documentType: VendorDocumentType;
  status: 'verified' | 'rejected';
  reason?: string;
}): Promise<VendorActionResult> {
  const parsed = vendorDocumentVerificationSchema.safeParse({
    vendorId,
    documentType,
    status,
    reason: reason || undefined
  });
  if (!parsed.success) return validationFailure(parsed.error, 'document', vendorId);

  const admin = await requireAdmin();
  const supabase = createAdminClient();
  const values = parsed.data;

  const { data: vendor, error: vendorError } = await supabase
    .from('vendors')
    .select('id, documents')
    .eq('id', values.vendorId)
    .maybeSingle();

  if (vendorError) {
    logVendorAdminFailure('vendors.select', values.vendorId, vendorError);
    return { ok: false, error: 'Could not load the vendor.' };
  }
  if (!vendor) {
    logVendorAdminFailure('vendors.select', values.vendorId, new Error('Vendor not found'));
    return { ok: false, error: 'Vendor not found.' };
  }

  const documents = parseVendorDocuments(vendor.documents);
  const existing = documents[values.documentType];
  if (!existing) {
    logVendorAdminFailure(
      'documents.check',
      values.vendorId,
      new Error(`Document ${values.documentType} has not been uploaded`)
    );
    return { ok: false, error: 'That document has not been uploaded.' };
  }

  const cleaned: VendorDocumentMeta = cleanVendorDocumentMeta({ ...existing, status: values.status });
  if (values.status === 'rejected' && values.reason) cleaned.reason = values.reason;
  if (values.status === 'verified') delete cleaned.reason;
  documents[values.documentType] = cleaned;
  documents.verification_status = vendorVerificationStatus(documents);

  const { data: updated, error: updateError } = await supabase
    .from('vendors')
    .update({ documents: toJson(documents) })
    .eq('id', values.vendorId)
    .select('id')
    .maybeSingle();

  if (updateError) {
    logVendorAdminFailure('vendors.update', values.vendorId, updateError);
    return { ok: false, error: 'Could not update the document.' };
  }
  if (!updated) {
    logVendorAdminFailure('vendors.update', values.vendorId, new Error('No vendor row was updated'));
    return { ok: false, error: 'Vendor not found or already up to date.' };
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: admin.user.id,
      action: values.status === 'verified' ? 'verify_vendor_document' : 'reject_vendor_document',
      entityType: 'vendor_document',
      entityId: values.vendorId,
      changes: asJson({
        documentType: values.documentType,
        status: values.status,
        reason: values.reason ?? null
      })
    });
  } catch (error) {
    auditWarning = true;
    logVendorAdminFailure('audit_logs.insert', values.vendorId, error);
  }

  revalidateVendor(values.vendorId);
  return {
    ok: true,
    message: withAuditWarning(
      values.status === 'verified' ? 'Document verified.' : 'Document rejected.',
      auditWarning
    ),
    auditWarning
  };
}

type AdminVendorCreateInput = {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  address?: string | null;
  gstNo?: string | null;
};

function dbErrorMessage(error: unknown, fallback: string): string {
  const message = errorFieldValue(error, 'message') ?? (error instanceof Error ? error.message : null) ?? fallback;
  const code = errorFieldValue(error, 'code');
  return code ? `${message} (code ${code})` : message;
}

function isEmailExistsError(error: unknown): boolean {
  const code = errorFieldValue(error, 'code');
  if (code === 'email_exists' || code === 'user_already_exists') return true;
  const message = (errorFieldValue(error, 'message') ?? '').toLowerCase();
  return message.includes('already') || message.includes('exists') || message.includes('registered');
}

function vendorAuthMetadata(values: AdminVendorCreateInput) {
  return {
    full_name: values.ownerName,
    phone: values.phone,
    business_name: values.businessName,
    owner_name: values.ownerName,
    city: values.city,
    address: values.address ?? null,
    registration_type: 'vendor'
  };
}

async function rollbackCreatedAuthUser(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string
) {
  const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
  if (deleteError) logVendorAdminFailure('auth.admin.deleteUser_rollback', userId, deleteError);
}

// Runs the profile upsert and the vendors insert, then treats everything after
// the vendors row exists as best-effort post-commit work. Rollback of the auth
// user is only allowed when this request created it AND a step before the
// vendors insert failed.
async function provisionVendorAccount({
  supabase,
  adminUserId,
  userId,
  values,
  password,
  createdHere,
  reusedExistingAccount,
  step
}: {
  supabase: ReturnType<typeof createAdminClient>;
  adminUserId: string;
  userId: string;
  values: AdminVendorCreateInput;
  password: string;
  createdHere: boolean;
  reusedExistingAccount: boolean;
  step: string;
}): Promise<AdminVendorCreateResult> {
  const { error: profileError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        role: 'vendor',
        full_name: values.ownerName,
        phone: values.phone
      },
      { onConflict: 'id' }
    );

  if (profileError) {
    logVendorAdminFailure(`${step}.profile.upsert`, userId, profileError);
    if (createdHere) await rollbackCreatedAuthUser(supabase, userId);
    return {
      ok: false,
      message: `Vendor profile could not be saved: ${dbErrorMessage(profileError, 'unknown error')}`
    };
  }

  const now = new Date().toISOString();
  const { data: vendorRow, error: vendorError } = await supabase
    .from('vendors')
    .insert({
      profile_id: userId,
      business_name: values.businessName,
      owner_name: values.ownerName,
      phone: values.phone,
      email: values.email,
      address: values.address ?? null,
      city: values.city,
      gst_no: values.gstNo ?? null,
      documents: {},
      approval_status: 'approved',
      approved_at: now,
      approved_by: adminUserId
    })
    .select('id')
    .maybeSingle();

  if (vendorError || !vendorRow) {
    const failure = vendorError ?? new Error('No vendor row was created');
    logVendorAdminFailure(`${step}.vendors.insert`, userId, failure);
    if (createdHere) await rollbackCreatedAuthUser(supabase, userId);
    return {
      ok: false,
      message: `Vendor record could not be saved: ${dbErrorMessage(failure, 'unknown error')}`
    };
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: adminUserId,
      action: 'create_vendor',
      entityType: 'vendor',
      entityId: vendorRow.id,
      changes: asJson({
        email: values.email,
        business_name: values.businessName,
        owner_name: values.ownerName,
        phone: values.phone,
        city: values.city,
        approved: true,
        reused_existing_account: reusedExistingAccount
      })
    });
  } catch (error) {
    auditWarning = true;
    logVendorAdminFailure('audit_logs.insert', vendorRow.id, error);
  }

  try {
    revalidatePath('/admin/vendors');
    revalidatePath(`/admin/vendors/${vendorRow.id}`);
  } catch (error) {
    console.error('[admin/vendors] post-commit failure', {
      step: 'revalidatePath',
      vendorId: vendorRow.id,
      message: error instanceof Error ? error.message : String(error)
    });
  }

  return {
    ok: true,
    message: withAuditWarning(
      reusedExistingAccount
        ? 'Existing account linked and approved as a vendor.'
        : 'Vendor created and approved.',
      auditWarning
    ),
    credentials: { email: values.email, password },
    auditWarning
  };
}

function resolvedAccountFailure(
  kind: 'admin' | 'driver_in_use' | 'vendor' | 'none' | 'error' | 'reusable',
  vendorId?: string
): AdminVendorCreateResult | null {
  if (kind === 'admin') {
    return { ok: false, message: 'This email belongs to an admin account.' };
  }
  if (kind === 'driver_in_use') {
    return {
      ok: false,
      message: 'This email belongs to a driver account that is already assigned to an ambulance.'
    };
  }
  if (kind === 'vendor') {
    return {
      ok: false,
      code: 'already_vendor',
      vendorId,
      message: 'This email is already a vendor.'
    };
  }
  return null;
}

export async function createVendorByAdminAction(input: unknown): Promise<AdminVendorCreateResult> {
  const adminUser = await requireAdmin();
  const parsed = adminVendorCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: zodMessage(parsed.error),
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const values = parsed.data;
  const supabase = createAdminClient();
  const password = generateTemporaryPassword();

  const resolved = await resolveAccountByEmail(values.email);
  if (resolved.kind === 'error') {
    return { ok: false, message: 'Could not check the account. Please try again.' };
  }

  const blocked = resolvedAccountFailure(resolved.kind, resolved.kind === 'vendor' ? resolved.vendorId : undefined);
  if (blocked) return blocked;

  if (resolved.kind === 'reusable') {
    const { error: updateError } = await supabase.auth.admin.updateUserById(resolved.userId, {
      password,
      email_confirm: true,
      user_metadata: vendorAuthMetadata(values)
    });
    if (updateError) {
      logVendorAdminFailure('auth.admin.updateUserById', resolved.userId, updateError);
      return {
        ok: false,
        message: `The existing account could not be updated: ${dbErrorMessage(updateError, 'unknown error')}`
      };
    }

    return provisionVendorAccount({
      supabase,
      adminUserId: adminUser.user.id,
      userId: resolved.userId,
      values,
      password,
      createdHere: false,
      reusedExistingAccount: true,
      step: 'vendor.create.reused_existing_user'
    });
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email: values.email,
    password,
    email_confirm: true,
    user_metadata: vendorAuthMetadata(values)
  });

  if (createError) {
    logVendorAdminFailure('auth.admin.createUser', values.email, createError);
    if (isEmailExistsError(createError)) {
      const retry = await resolveAccountByEmail(values.email);
      if (retry.kind === 'vendor') {
        return {
          ok: false,
          code: 'already_vendor',
          vendorId: retry.vendorId,
          message: 'This email is already a vendor.'
        };
      }
      const retryBlocked = resolvedAccountFailure(retry.kind);
      if (retryBlocked) return retryBlocked;
      if (retry.kind === 'reusable') {
        const { error: updateError } = await supabase.auth.admin.updateUserById(retry.userId, {
          password,
          email_confirm: true,
          user_metadata: vendorAuthMetadata(values)
        });
        if (updateError) {
          logVendorAdminFailure('auth.admin.updateUserById', retry.userId, updateError);
          return {
            ok: false,
            message: `The existing account could not be updated: ${dbErrorMessage(updateError, 'unknown error')}`
          };
        }
        return provisionVendorAccount({
          supabase,
          adminUserId: adminUser.user.id,
          userId: retry.userId,
          values,
          password,
          createdHere: false,
          reusedExistingAccount: true,
          step: 'vendor.create.reused_existing_user'
        });
      }
    }
    return { ok: false, message: mapAuthError(createError).message };
  }

  const user = created.user;
  if (!user) {
    logVendorAdminFailure('auth.admin.createUser', values.email, new Error('createUser returned no user'));
    return { ok: false, message: 'The vendor account could not be created. Please try again.' };
  }

  return provisionVendorAccount({
    supabase,
    adminUserId: adminUser.user.id,
    userId: user.id,
    values,
    password,
    createdHere: true,
    reusedExistingAccount: false,
    step: 'vendor.create'
  });
}

export async function adminResetVendorPasswordAction(vendorId: string): Promise<AdminVendorPasswordResetResult> {
  const adminUser = await requireAdmin();
  const parsed = vendorIdSchema.safeParse({ vendorId });
  if (!parsed.success) {
    logVendorAdminFailure('validation.reset_password', vendorId, parsed.error);
    return { ok: false, message: zodMessage(parsed.error) };
  }

  const id = parsed.data.vendorId;
  const supabase = createAdminClient();

  const { data: vendor, error: vendorError } = await supabase
    .from('vendors')
    .select('id, profile_id, email')
    .eq('id', id)
    .maybeSingle();

  if (vendorError) {
    logVendorAdminFailure('vendors.select', id, vendorError);
    return { ok: false, message: 'Could not load the vendor.' };
  }
  if (!vendor) {
    logVendorAdminFailure('vendors.select', id, new Error('Vendor not found'));
    return { ok: false, message: 'Vendor not found.' };
  }

  const password = generateTemporaryPassword();
  const { error: updateError } = await supabase.auth.admin.updateUserById(vendor.profile_id, {
    password,
    email_confirm: true
  });

  if (updateError) {
    logVendorAdminFailure('auth.admin.updateUserById', vendor.profile_id, updateError);
    return {
      ok: false,
      message: `Password could not be reset: ${dbErrorMessage(updateError, 'unknown error')}`
    };
  }

  let email = vendor.email;
  if (!email) {
    const { data: authUser, error: authError } = await supabase.auth.admin.getUserById(vendor.profile_id);
    if (authError) {
      logVendorAdminFailure('auth.admin.getUserById', id, authError);
    } else {
      email = authUser.user?.email ?? null;
    }
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: adminUser.user.id,
      action: 'reset_vendor_password',
      entityType: 'vendor',
      entityId: id,
      changes: asJson({ email })
    });
  } catch (error) {
    auditWarning = true;
    logVendorAdminFailure('audit_logs.insert', id, error);
  }

  try {
    revalidatePath(`/admin/vendors/${id}`);
  } catch (error) {
    console.error('[admin/vendors] post-commit failure', {
      step: 'revalidatePath',
      vendorId: id,
      message: error instanceof Error ? error.message : String(error)
    });
  }

  return {
    ok: true,
    message: withAuditWarning(
      'Temporary password generated. Share it with the vendor; it is shown only once.',
      auditWarning
    ),
    credentials: { email: email ?? '', password },
    auditWarning
  };
}
