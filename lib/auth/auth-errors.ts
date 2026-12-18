import { randomBytes } from 'node:crypto';
import { errorFieldValue } from '@/lib/error-fields';

export type MappedAuthErrorField = 'email' | 'password';

export type MappedAuthError = {
  message: string;
  code: string | null;
  field?: MappedAuthErrorField;
};

function authErrorReference(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

function errorCode(error: unknown): string | null {
  return errorFieldValue(error, 'code');
}

function errorMessageText(error: unknown): string {
  const message = errorFieldValue(error, 'message');
  if (message) return message.toLowerCase();
  if (error instanceof Error) return error.message.toLowerCase();
  return String(error).toLowerCase();
}

const mappedByCode: Record<string, MappedAuthError> = {
  email_address_invalid: {
    message: 'Please enter a valid email address, for example name@gmail.com.',
    code: 'email_address_invalid',
    field: 'email'
  },
  user_already_exists: {
    message: 'This email is already registered. Please log in, or use Forgot password.',
    code: 'user_already_exists',
    field: 'email'
  },
  email_exists: {
    message: 'This email is already registered. Please log in, or use Forgot password.',
    code: 'email_exists',
    field: 'email'
  },
  weak_password: {
    message: 'Password is too weak. Use at least 8 characters with letters and numbers.',
    code: 'weak_password',
    field: 'password'
  },
  over_email_send_rate_limit: {
    message: 'Too many attempts. Please wait a few minutes and try again.',
    code: 'over_email_send_rate_limit'
  },
  over_request_rate_limit: {
    message: 'Too many attempts. Please wait a few minutes and try again.',
    code: 'over_request_rate_limit'
  },
  signup_disabled: {
    message: 'New sign-ups are currently disabled. Please contact support.',
    code: 'signup_disabled'
  },
  email_not_confirmed: {
    message: 'Please confirm your email first.',
    code: 'email_not_confirmed'
  },
  invalid_credentials: {
    message: 'Email or password is incorrect.',
    code: 'invalid_credentials'
  }
};

const messageMatchers: { pattern: RegExp; result: MappedAuthError }[] = [
  {
    pattern: /email address ".*" is invalid|invalid email|email.*not.*valid/,
    result: mappedByCode.email_address_invalid
  },
  {
    pattern: /already (been )?registered|already exists|user already registered/,
    result: mappedByCode.user_already_exists
  },
  {
    pattern: /weak password|password should be at least|password.*too (short|weak)/,
    result: mappedByCode.weak_password
  },
  {
    pattern: /rate limit|too many requests|too many attempts/,
    result: mappedByCode.over_request_rate_limit
  },
  {
    pattern: /sign.?up.*disabled|signup.*disabled/,
    result: mappedByCode.signup_disabled
  },
  {
    pattern: /email not confirmed/,
    result: mappedByCode.email_not_confirmed
  },
  {
    pattern: /invalid login credentials/,
    result: mappedByCode.invalid_credentials
  }
];

/**
 * Maps a Supabase auth error to a user-safe message. Matching uses error.code
 * first; error.message patterns are only consulted when no code is present.
 * Unrecognised errors get a generic message plus a short reference id that
 * correlates with the server-side log entry for the same failure.
 */
export function mapAuthError(error: unknown): MappedAuthError {
  const code = errorCode(error);
  if (code && mappedByCode[code]) return mappedByCode[code];

  if (!code) {
    const message = errorMessageText(error);
    for (const matcher of messageMatchers) {
      if (matcher.pattern.test(message)) return matcher.result;
    }
  }

  return {
    message: `Something went wrong. Please try again. Reference: ${authErrorReference()}`,
    code: null
  };
}
