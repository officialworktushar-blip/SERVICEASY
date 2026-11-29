import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';

type LogAdminActionInput = {
  action: string;
  entityType: string;
  entityId?: string | null;
  changes?: Json;
  adminId?: string | null;
};

export async function logAdminAction({
  action,
  entityType,
  entityId = null,
  changes = {},
  adminId
}: LogAdminActionInput) {
  const resolvedAdminId = adminId ?? (await getCurrentUser())?.user.id ?? null;
  const supabase = createClient();
  const { error } = await supabase.from('audit_logs').insert({
    admin_id: resolvedAdminId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    changes
  });

  if (error) throw new Error('Failed to write audit log');
}
