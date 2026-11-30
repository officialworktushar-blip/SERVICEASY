import type { SupabaseClient } from '@supabase/supabase-js';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/types';

type LogAdminActionInput = {
  action: string;
  entityType: string;
  entityId?: string | null;
  changes?: Json;
  adminId?: string | null;
  client?: SupabaseClient<Database>;
  skipSessionLookup?: boolean;
};

export async function logAdminAction({
  action,
  entityType,
  entityId = null,
  changes = {},
  adminId,
  client,
  skipSessionLookup = false
}: LogAdminActionInput) {
  const resolvedAdminId =
    adminId !== undefined
      ? adminId
      : skipSessionLookup
        ? null
        : (await getCurrentUser())?.user.id ?? null;
  const supabase = client ?? createAdminClient();
  const { error } = await supabase.from('audit_logs').insert({
    admin_id: resolvedAdminId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    changes
  });

  if (error) throw new Error('Failed to write audit log');
}

export async function logAdminActionSafe(input: LogAdminActionInput) {
  try {
    await logAdminAction(input);
    return false;
  } catch {
    console.error('[admin] audit log failed', { action: input.action, entityType: input.entityType });
    return true;
  }
}

export function withAuditWarning(message: string, auditWarning: boolean) {
  return auditWarning
    ? `${message} Audit logging failed; ask an administrator to review this action.`
    : message;
}
