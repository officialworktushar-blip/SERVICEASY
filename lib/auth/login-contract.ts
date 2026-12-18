import { z } from 'zod';

export type LoginPortal = 'admin' | 'vendor' | 'driver' | 'customer';

/**
 * A safe redirect target is a same-origin relative path: it must start with a
 * single '/', must not start with '//' (protocol-relative URL), must not
 * contain a backslash (which browsers may normalize into a host change) and
 * must not contain a URI scheme.
 */
export function isSafeRelativePath(value: string): boolean {
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  if (value.includes('\\')) return false;
  if (/[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return false;
  return true;
}

const safeRelativePathSchema = z
  .string()
  .refine(isSafeRelativePath, 'Redirect target must be a safe relative path');

export const loginSuccessSchema = z.object({
  ok: z.literal(true),
  redirectTo: safeRelativePathSchema,
  message: z.string().optional()
});

export const loginFailureSchema = z.object({
  ok: z.literal(false),
  error: z.string(),
  code: z.string().optional(),
  fieldErrors: z.record(z.array(z.string())).optional()
});

export type LoginSuccess = z.infer<typeof loginSuccessSchema>;
export type LoginFailure = z.infer<typeof loginFailureSchema>;

export function buildLoginSuccess(redirectTo: string, message?: string): LoginSuccess {
  return loginSuccessSchema.parse({
    ok: true,
    redirectTo,
    ...(message ? { message } : {})
  });
}

export function buildLoginFailure(input: {
  error: string;
  code?: string;
  fieldErrors?: Record<string, string | string[]>;
}): LoginFailure {
  const fieldErrors = input.fieldErrors
    ? Object.fromEntries(
        Object.entries(input.fieldErrors).map(([key, messages]) => [
          key,
          Array.isArray(messages) ? messages : [messages]
        ])
      )
    : undefined;

  return loginFailureSchema.parse({
    ok: false,
    error: input.error,
    ...(input.code ? { code: input.code } : {}),
    ...(fieldErrors ? { fieldErrors } : {})
  });
}

export function defaultRedirectForPortal(portal: LoginPortal): string {
  switch (portal) {
    case 'admin':
      return '/admin';
    case 'vendor':
      return '/vendor';
    case 'driver':
      return '/responder';
    case 'customer':
      return '/';
  }
}
