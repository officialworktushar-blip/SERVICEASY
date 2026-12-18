import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  getRoleRedirect,
  type AuthContext,
  type AuthProfile,
  type AuthResponder,
  type AuthVendor
} from '@/lib/auth';
import { mapAuthError } from '@/lib/auth/auth-errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { ApprovalStatus, UserRole } from '@/lib/supabase/types';
import { userRoleValues } from '@/lib/enums';
import {
  buildLoginFailure,
  buildLoginSuccess,
  isSafeRelativePath
} from '@/lib/auth/login-contract';
import { loginSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

type LoginDiagnostics = {
  portal: string;
  maskedEmail: string;
};

function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`;
}

function loginPortal(role: UserRole | undefined): string {
  if (role === 'admin') return 'admin';
  if (role === 'responder') return 'driver';
  if (role === 'vendor') return 'vendor';
  return 'customer';
}

const loginDiagnosticsSchema = z.object({
  email: z.string().optional(),
  role: z.enum(userRoleValues).optional()
});

function diagnosticsFromPayload(payload: unknown): LoginDiagnostics {
  const isObject = payload !== null && typeof payload === 'object';
  const partial = loginDiagnosticsSchema.safeParse(isObject ? payload : {});
  const email = partial.success ? partial.data.email : undefined;
  const role = partial.success ? partial.data.role : undefined;
  return {
    portal: isObject ? loginPortal(role) : 'unknown',
    maskedEmail: email ? maskEmail(email) : '***'
  };
}

function logLoginFailure(
  step: string,
  userId: string | null,
  error: unknown,
  context: Record<string, unknown> = {}
) {
  let message = error instanceof Error ? error.message : String(error);
  let code: unknown = null;
  let details: unknown = null;
  let hint: unknown = null;
  let status: unknown = null;
  if (error && typeof error === 'object') {
    if ('message' in error && typeof error.message === 'string') message = error.message;
    if ('code' in error) code = error.code;
    if ('details' in error) details = error.details;
    if ('hint' in error) hint = error.hint;
    if ('status' in error) status = error.status;
  }

  console.error('[auth/login] failure', {
    step,
    userId,
    ...context,
    message,
    code,
    details,
    hint,
    status
  });
}

async function signOutAfterFailure(
  supabase: ReturnType<typeof createClient>,
  userId: string | null,
  diagnostics: LoginDiagnostics
) {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) logLoginFailure('auth.signOut_after_failure', userId, error, diagnostics);
  } catch (error) {
    logLoginFailure('auth.signOut_after_failure', userId, error, diagnostics);
  }
}

function resolveRedirectTarget(
  next: string | undefined,
  roleRedirect: string,
  expectedRole: UserRole | undefined,
  userId: string,
  diagnostics: LoginDiagnostics
) {
  const fallback = (reason: string) => {
    console.error('[auth/login] redirect fallback', {
      step: 'redirect.resolve',
      userId,
      reason,
      ...diagnostics
    });
    return roleRedirect;
  };

  if (!next) return roleRedirect;
  if (!isSafeRelativePath(next)) return fallback('unsafe_next');
  if (expectedRole === 'admin' && !next.startsWith('/admin')) return fallback('next_outside_admin');
  if (expectedRole === 'responder' && !next.startsWith('/responder')) return fallback('next_outside_responder');
  if (expectedRole === 'vendor' && !next.startsWith('/vendor')) return fallback('next_outside_vendor');
  if (
    expectedRole === 'customer' &&
    (next.startsWith('/admin') || next.startsWith('/responder') || next.startsWith('/vendor'))
  ) {
    return fallback('next_outside_customer');
  }
  return next;
}

type VendorRow = {
  id: string;
  approval_status: ApprovalStatus;
  business_name: string;
};

function metadataString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

// A vendor profile can exist without its vendors row when an earlier signup
// failed partway. The registration action stores the business details in the
// auth user metadata, so the first successful sign-in repairs the row with
// status 'pending' (never 'approved').
async function trySelfHealVendorRow(
  admin: ReturnType<typeof createAdminClient>,
  user: User,
  profile: AuthProfile,
  diagnostics: LoginDiagnostics
): Promise<{ row: VendorRow | null; fatal: boolean }> {
  const meta: Record<string, unknown> = user.user_metadata ?? {};
  const businessName =
    metadataString(meta.business_name) ??
    metadataString(meta.owner_name) ??
    metadataString(profile.full_name) ??
    metadataString(user.email);
  const ownerName =
    metadataString(meta.owner_name) ??
    metadataString(meta.full_name) ??
    metadataString(profile.full_name) ??
    'Vendor';
  const phone =
    metadataString(meta.phone) ?? metadataString(profile.phone) ?? metadataString(user.phone);
  const city = metadataString(meta.city);
  const address = metadataString(meta.address);

  // vendors.business_name/owner_name/phone are NOT NULL with length checks, so
  // refuse to heal when the metadata cannot produce a valid row.
  if (
    !businessName ||
    businessName.length < 2 ||
    businessName.length > 160 ||
    !ownerName ||
    ownerName.length < 2 ||
    ownerName.length > 120 ||
    !phone ||
    phone.length < 10 ||
    phone.length > 20
  ) {
    logLoginFailure('vendors.self_heal', user.id, new Error('Missing vendor details in auth metadata'), diagnostics);
    return { row: null, fatal: false };
  }

  const { data: healed, error: healError } = await admin
    .from('vendors')
    .insert({
      profile_id: user.id,
      business_name: businessName,
      owner_name: ownerName,
      phone,
      email: user.email ?? null,
      address,
      city,
      gst_no: null,
      documents: {},
      approval_status: 'pending'
    })
    .select('id, approval_status, business_name')
    .maybeSingle();

  if (healError) {
    logLoginFailure('vendors.self_heal.insert', user.id, healError, diagnostics);
    return { row: null, fatal: true };
  }
  if (!healed) {
    logLoginFailure('vendors.self_heal.insert', user.id, new Error('No vendor row was created'), diagnostics);
    return { row: null, fatal: true };
  }

  // Public registration stores registration_type 'vendor' in the auth metadata
  // but handle_new_user() only honours 'responder', so a customer-profiled
  // signup is promoted to 'vendor' here once its pending row exists.
  if (profile.role !== 'vendor') {
    const { error: promoteError } = await admin
      .from('profiles')
      .update({ role: 'vendor' })
      .eq('id', user.id);
    if (promoteError) {
      logLoginFailure('profiles.promote_vendor', user.id, promoteError, diagnostics);
      return { row: null, fatal: true };
    }
    profile.role = 'vendor';
  }

  return { row: healed, fatal: false };
}

function vendorStatusMessage(status: AuthVendor['approval_status']): string | null {
  switch (status) {
    case 'pending':
      return 'Your vendor application is still under review. Complete your profile and documents.';
    case 'rejected':
      return 'Your vendor application was not approved. You can review your profile or contact support.';
    case 'suspended':
      return 'Your vendor account is suspended. Contact support for assistance.';
    default:
      return null;
  }
}

export async function POST(request: Request) {
  let payload: unknown = null;
  try {
    payload = await request.json();
  } catch {
    payload = null;
  }

  const earlyDiagnostics = diagnosticsFromPayload(payload);

  const rate = await rateLimit(`auth:login:${clientIp(request)}`, 10, 600);
  if (!rate.allowed) {
    logLoginFailure('rate.limit', null, new Error('Too many sign-in attempts'), earlyDiagnostics);
    return NextResponse.json(
      buildLoginFailure({
        error: 'Too many sign-in attempts. Please wait a few minutes.',
        code: 'rate_limited'
      }),
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  if (payload === null) {
    logLoginFailure('request.json', null, new Error('Request body is not valid JSON'), earlyDiagnostics);
    return NextResponse.json(
      buildLoginFailure({ error: 'Invalid request.', code: 'invalid_request' }),
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) {
    logLoginFailure('request.validate', null, parsed.error, earlyDiagnostics);
    return NextResponse.json(
      buildLoginFailure({
        error: zodMessage(parsed.error),
        code: 'validation_failed',
        fieldErrors: zodFieldErrors(parsed.error)
      }),
      { status: 400 }
    );
  }

  const { email, password, role: expectedRole, next } = parsed.data;
  const diagnostics: LoginDiagnostics = { portal: loginPortal(expectedRole), maskedEmail: maskEmail(email) };
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    logLoginFailure('auth.signInWithPassword', null, error, diagnostics);
    const code = typeof error.code === 'string' ? error.code : '';
    const message = typeof error.message === 'string' ? error.message : '';
    const mapped = mapAuthError(error);
    if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
      return NextResponse.json(
        buildLoginFailure({
          error: mapped.message,
          code: 'invalid_credentials'
        }),
        { status: 400 }
      );
    }
    if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
      return NextResponse.json(
        buildLoginFailure({
          error: mapped.message,
          code: 'email_not_confirmed'
        }),
        { status: 400 }
      );
    }
    if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
      return NextResponse.json(
        buildLoginFailure({
          error: mapped.message,
          code
        }),
        { status: 429 }
      );
    }
    return NextResponse.json(
      buildLoginFailure({ error: mapped.message, code: mapped.code ?? 'login_failed' }),
      { status: 500 }
    );
  }

  const user = data.user;
  if (!user?.id) {
    logLoginFailure('auth.signInWithPassword', null, new Error('Password sign-in returned no user id'), diagnostics);
    await signOutAfterFailure(supabase, null, diagnostics);
    return NextResponse.json(
      buildLoginFailure({ error: 'Unable to sign in. Please try again.', code: 'no_user' }),
      { status: 500 }
    );
  }

  const userId = user.id;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    logLoginFailure('admin.createClient', userId, error, diagnostics);
    await signOutAfterFailure(supabase, userId, diagnostics);
    return NextResponse.json(
      buildLoginFailure({
        error: 'Unable to verify your account right now. Please try again.',
        code: 'verification_failed'
      }),
      { status: 500 }
    );
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, full_name, phone')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    logLoginFailure('profiles.select', userId, profileError, diagnostics);
    await signOutAfterFailure(supabase, userId, diagnostics);
    return NextResponse.json(
      buildLoginFailure({
        error: 'Unable to verify your account right now. Please try again.',
        code: 'verification_failed'
      }),
      { status: 500 }
    );
  }

  if (!profile) {
    logLoginFailure('profiles.select', userId, new Error('No profile row found for authenticated user'), diagnostics);
    await signOutAfterFailure(supabase, userId, diagnostics);
    return NextResponse.json(
      buildLoginFailure({
        error: 'Your account profile is missing. Please contact support.',
        code: 'profile_missing'
      }),
      { status: 403 }
    );
  }

  // Public vendor registration stores registration_type 'vendor' in the auth
  // metadata while the profile may still be 'customer' until self-heal runs.
  const registrationType = metadataString(user.user_metadata?.registration_type);
  const vendorSignup =
    profile.role === 'vendor' ||
    (profile.role === 'customer' && registrationType === 'vendor');
  const accessRole = vendorSignup && profile.role === 'customer' ? 'vendor' : profile.role;

  if (expectedRole && accessRole !== expectedRole) {
    logLoginFailure('role.check', userId, new Error('Account role does not match the requested sign-in role'), {
      expectedRole,
      actualRole: profile.role,
      ...diagnostics
    });
    await signOutAfterFailure(supabase, userId, diagnostics);
    const label =
      expectedRole === 'admin'
        ? 'admin'
        : expectedRole === 'responder'
          ? 'responder'
          : expectedRole === 'vendor'
            ? 'vendor'
            : 'customer';
    return NextResponse.json(
      buildLoginFailure({
        error: `This account does not have ${label} access.`,
        code: 'role_mismatch'
      }),
      { status: 403 }
    );
  }

  let responder: AuthResponder | null = null;
  if (expectedRole === 'responder' || profile.role === 'responder') {
    const { data: responderRow, error: responderError } = await admin
      .from('responders')
      .select('id, approval_status, status')
      .eq('profile_id', userId)
      .maybeSingle();

    if (responderError) {
      logLoginFailure('responders.select', userId, responderError, diagnostics);
      await signOutAfterFailure(supabase, userId, diagnostics);
      return NextResponse.json(
        buildLoginFailure({
          error: 'Unable to verify your account right now. Please try again.',
          code: 'verification_failed'
        }),
        { status: 500 }
      );
    }

    if (!responderRow && expectedRole === 'responder') {
      logLoginFailure('responders.select', userId, new Error('No responder row found for authenticated responder'), diagnostics);
      await signOutAfterFailure(supabase, userId, diagnostics);
      return NextResponse.json(
        buildLoginFailure({
          error: 'Your responder details are missing. Please contact support.',
          code: 'responder_profile_missing'
        }),
        { status: 403 }
      );
    }

    responder = responderRow
      ? {
          id: responderRow.id,
          approval_status: responderRow.approval_status,
          status: responderRow.status
        }
      : null;
  }

  let vendor: AuthVendor | null = null;
  if (expectedRole === 'vendor' || vendorSignup) {
    let vendorRow: VendorRow | null = null;
    const { data: vendorData, error: vendorError } = await admin
      .from('vendors')
      .select('id, approval_status, business_name')
      .eq('profile_id', userId)
      .maybeSingle();

    if (vendorError) {
      logLoginFailure('vendors.select', userId, vendorError, diagnostics);
      await signOutAfterFailure(supabase, userId, diagnostics);
      return NextResponse.json(
        buildLoginFailure({
          error: 'Unable to verify your account right now. Please try again.',
          code: 'verification_failed'
        }),
        { status: 500 }
      );
    }
    vendorRow = vendorData;

    if (!vendorRow && vendorSignup) {
      const healed = await trySelfHealVendorRow(admin, user, profile, diagnostics);
      if (healed.fatal) {
        await signOutAfterFailure(supabase, userId, diagnostics);
        return NextResponse.json(
          buildLoginFailure({
            error: 'Unable to verify your account right now. Please try again.',
            code: 'verification_failed'
          }),
          { status: 500 }
        );
      }
      vendorRow = healed.row;
    }

    if (!vendorRow && expectedRole === 'vendor') {
      logLoginFailure('vendors.select', userId, new Error('No vendor row found for authenticated vendor'), diagnostics);
      await signOutAfterFailure(supabase, userId, diagnostics);
      return NextResponse.json(
        buildLoginFailure({
          error: 'Your vendor details are missing. Please contact support.',
          code: 'vendor_profile_missing'
        }),
        { status: 403 }
      );
    }

    if (vendorRow) {
      vendor = {
        id: vendorRow.id,
        approval_status: vendorRow.approval_status,
        business_name: vendorRow.business_name
      };
    }
  }

  const context: AuthContext = {
    user: { id: user.id, email: user.email ?? null, phone: user.phone ?? null },
    profile,
    responder,
    vendor
  };

  const roleRedirect = getRoleRedirect(context);
  const redirectTo = resolveRedirectTarget(next, roleRedirect, expectedRole, userId, diagnostics);
  const message = expectedRole === 'vendor' && vendor ? vendorStatusMessage(vendor.approval_status) : null;

  return NextResponse.json(buildLoginSuccess(redirectTo, message ?? undefined));
}
