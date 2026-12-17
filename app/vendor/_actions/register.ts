'use server';

import { randomBytes } from 'node:crypto';
import type { VendorRegisterResult } from '@/lib/action-result';
import { friendlyAuthError } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { vendorRegisterSchema, zodFieldErrors, zodMessage } from '@/lib/validation';

function newReference(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

function publicFailure(message: string, reference: string): VendorRegisterResult {
  return {
    ok: false,
    message: `${message} Reference: ${reference}`,
    error: `${message} Reference: ${reference}`
  };
}

function logRegistrationFailure(step: string, userId: string | null, error: unknown) {
  console.error('[vendor/register] failure', {
    step,
    userId,
    message: error instanceof Error ? error.message : String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint'),
    statusCode: errorFieldValue(error, 'statusCode')
  });
}

async function rollbackSignup(
  admin: ReturnType<typeof createAdminClient>,
  supabase: ReturnType<typeof createClient>,
  userId: string
) {
  // Only reached for auth users created by THIS request; a later step failed,
  // so the half-created account is removed (profile/vendors cascade with it).
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) logRegistrationFailure('auth.deleteUser_rollback', userId, deleteError);

  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) logRegistrationFailure('auth.signOut_rollback', userId, signOutError);
}

export async function registerVendorAction(input: {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  password: string;
  city: string;
  address: string;
  gstNo?: string | null;
}): Promise<VendorRegisterResult> {
  const parsed = vendorRegisterSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: zodMessage(parsed.error),
      error: zodMessage(parsed.error),
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const values = parsed.data;
  const supabase = createClient();
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    logRegistrationFailure('admin.createClient', null, error);
    return { ok: false, message: 'Registration is unavailable right now. Please try again.' };
  }

  const { data, error } = await supabase.auth.signUp({
    email: values.email,
    password: values.password,
    options: {
      data: {
        role: 'vendor',
        registration_type: 'vendor',
        full_name: values.ownerName,
        owner_name: values.ownerName,
        phone: values.phone,
        business_name: values.businessName,
        city: values.city,
        address: values.address
      }
    }
  });

  if (error) {
    logRegistrationFailure('auth.signUp', null, error);
    const code = errorFieldValue(error, 'code');
    if (code === 'user_already_exists') {
      return {
        ok: false,
        message: 'This email is already registered. Please log in, or use Forgot password.',
        error: 'This email is already registered. Please log in, or use Forgot password.'
      };
    }
    const reference = newReference();
    const message = `${friendlyAuthError(error.message)} Reference: ${reference}`;
    return { ok: false, message, error: message };
  }

  const user = data.user;
  if (!user) {
    logRegistrationFailure('auth.signUp', null, new Error('Sign up returned no user'));
    return publicFailure('Registration could not be completed. Please try again.', newReference());
  }

  if (user.identities && user.identities.length === 0) {
    logRegistrationFailure('auth.signUp', user.id, new Error('Email address already registered'));
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) logRegistrationFailure('auth.signOut_duplicate', user.id, signOutError);
    return {
      ok: false,
      message: 'This email is already registered. Please log in, or use Forgot password.',
      error: 'This email is already registered. Please log in, or use Forgot password.'
    };
  }

  const { error: profileError } = await admin
    .from('profiles')
    .upsert(
      {
        id: user.id,
        role: 'vendor',
        full_name: values.ownerName,
        phone: values.phone
      },
      { onConflict: 'id' }
    );

  if (profileError) {
    logRegistrationFailure('vendor.register.profile.upsert', user.id, profileError);
    await rollbackSignup(admin, supabase, user.id);
    return publicFailure('Your account could not be saved. Please try again.', newReference());
  }

  const { data: vendorRow, error: vendorError } = await admin
    .from('vendors')
    .insert({
      profile_id: user.id,
      business_name: values.businessName,
      owner_name: values.ownerName,
      phone: values.phone,
      email: values.email,
      address: values.address,
      city: values.city,
      gst_no: values.gstNo ?? null,
      documents: {},
      approval_status: 'pending'
    })
    .select('id')
    .maybeSingle();

  if (vendorError) {
    logRegistrationFailure('vendor.register.vendors.insert', user.id, vendorError);
    await rollbackSignup(admin, supabase, user.id);
    return publicFailure('Your vendor profile could not be saved. Please try again.', newReference());
  }
  if (!vendorRow) {
    logRegistrationFailure(
      'vendor.register.vendors.insert',
      user.id,
      new Error('No vendor row was created')
    );
    await rollbackSignup(admin, supabase, user.id);
    return publicFailure('Your vendor profile could not be saved. Please try again.', newReference());
  }

  const needsConfirmation = !data.session;
  return {
    ok: true,
    message: needsConfirmation
      ? 'Check your email to confirm your account, then upload your documents for approval.'
      : 'Registration complete. Upload your documents for approval.',
    needsConfirmation,
    redirectTo: needsConfirmation ? null : '/vendor/profile'
  };
}
