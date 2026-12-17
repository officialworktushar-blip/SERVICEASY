'use server';

import { z } from 'zod';
import { publicEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  portal: z.enum(['admin', 'vendor', 'driver']).optional()
});

const neutralMessage = 'If this email is registered, a reset link has been sent.';

export async function requestPasswordReset(input: {
  email: string;
  portal?: string;
}): Promise<{ ok: boolean; message: string }> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Enter a valid email address.' };
  }

  const next = `/auth/reset-password${parsed.data.portal ? `?portal=${parsed.data.portal}` : ''}`;
  const redirectTo = `${publicEnv.siteUrl}/auth/callback?next=${encodeURIComponent(next)}`;

  try {
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo });
    if (error) {
      console.error('[auth/forgot-password] failure', {
        step: 'auth.resetPasswordForEmail',
        portal: parsed.data.portal ?? null,
        message: error.message,
        code: error.code ?? null
      });
    }
  } catch (error) {
    console.error('[auth/forgot-password] failure', {
      step: 'auth.resetPasswordForEmail',
      portal: parsed.data.portal ?? null,
      message: error instanceof Error ? error.message : String(error)
    });
  }

  return { ok: true, message: neutralMessage };
}
