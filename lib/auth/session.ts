import type { AuthError, User } from '@supabase/supabase-js';

export type SessionUserResult = {
  user: User | null;
  error: AuthError | Error | null;
};

type GetUserClient = {
  auth: {
    getUser: () => Promise<{
      data: { user: User | null };
      error: AuthError | null;
    }>;
  };
};

function isMissingSession(error: AuthError): boolean {
  return (
    error.name === 'AuthSessionMissingError' ||
    error.message === 'Auth session missing!' ||
    (error.status === 400 && error.message === 'Auth session missing!')
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Calls supabase.auth.getUser() and treats "Auth session missing!" as the
 * normal logged-out state instead of an error. Only genuinely unexpected
 * failures (network, invalid JWT, server) are logged.
 */
export async function getSessionUser(supabase: GetUserClient): Promise<SessionUserResult> {
  try {
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      if (isMissingSession(error)) {
        return { user: null, error: null };
      }
      console.error('[auth] session lookup failed', {
        message: error.message,
        status: error.status ?? null,
        code: error.code ?? null
      });
      return { user: null, error };
    }

    return { user: data.user ?? null, error: null };
  } catch (error) {
    const normalized = error instanceof Error ? error : new Error(errorMessage(error));
    console.error('[auth] session lookup failed', { message: normalized.message });
    return { user: null, error: normalized };
  }
}
