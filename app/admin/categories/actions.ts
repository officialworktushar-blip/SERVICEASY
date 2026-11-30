'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { logAdminActionSafe as logAdminAction, withAuditWarning } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { isJson } from '@/lib/utils';
import {
  categoryCreateSchema,
  categoryReorderSchema,
  categoryUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

function payloadFromForm(formData: FormData) {
  return {
    id: formData.get('id') || undefined,
    name: formData.get('name'),
    slug: formData.get('slug'),
    description: formData.get('description'),
    icon: formData.get('icon'),
    basePrice: Number(formData.get('basePrice')),
    perKmPrice: Number(formData.get('perKmPrice')),
    isActive: formData.get('isActive') === 'on',
    isEnquiryOnly: formData.get('isEnquiryOnly') === 'on',
    sortOrder: Number(formData.get('sortOrder'))
  };
}

function asJson(value: unknown): Json {
  if (!isJson(value)) {
    throw new Error('Value is not JSON-compatible.');
  }
  return value;
}

function refreshCategoryPages() {
  revalidatePath('/admin/categories');
  revalidatePath('/ambulances');
  revalidatePath('/');
}

export async function createCategoryAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = categoryCreateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const supabase = createClient();
  const { data, error } = await supabase
    .from('ambulance_categories')
    .insert({
      name: values.name,
      slug: values.slug,
      description: values.description,
      icon: values.icon,
      base_price: values.basePrice,
      per_km_price: values.perKmPrice,
      is_active: values.isActive,
      is_enquiry_only: values.isEnquiryOnly,
      sort_order: values.sortOrder
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.code === '23505' ? 'A category with this name or slug already exists.' : 'Could not create the category.'
    };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'create',
    entityType: 'ambulance_category',
    entityId: data.id,
    changes: asJson(values)
  });
  refreshCategoryPages();
  return { ok: true, message: withAuditWarning('Category created.', auditWarning), auditWarning };
}

export async function updateCategoryAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = categoryUpdateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const supabase = createClient();
  const { data: before } = await supabase
    .from('ambulance_categories')
    .select('*')
    .eq('id', values.id)
    .maybeSingle();

  const { error } = await supabase
    .from('ambulance_categories')
    .update({
      name: values.name,
      slug: values.slug,
      description: values.description,
      icon: values.icon,
      base_price: values.basePrice,
      per_km_price: values.perKmPrice,
      is_active: values.isActive,
      is_enquiry_only: values.isEnquiryOnly,
      sort_order: values.sortOrder
    })
    .eq('id', values.id);

  if (error) {
    return {
      ok: false,
      error: error.code === '23505' ? 'A category with this name or slug already exists.' : 'Could not update the category.'
    };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'update',
    entityType: 'ambulance_category',
    entityId: values.id,
    changes: asJson({ before, after: values })
  });
  refreshCategoryPages();
  return { ok: true, message: withAuditWarning('Category updated.', auditWarning), auditWarning };
}

export async function deleteCategoryAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get('id') || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Invalid category.' };

  const supabase = createClient();
  const { data: before } = await supabase
    .from('ambulance_categories')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!before) return { ok: false, error: 'Category not found.' };

  const { error } = await supabase.from('ambulance_categories').delete().eq('id', id);
  if (error) {
    return { ok: false, error: 'This category is in use and cannot be deleted.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'delete',
    entityType: 'ambulance_category',
    entityId: id,
    changes: asJson(before)
  });
  refreshCategoryPages();
  return { ok: true, message: withAuditWarning('Category deleted.', auditWarning), auditWarning };
}

export async function reorderCategoriesAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const raw = formData.get('orderedIds');
  let orderedIds: unknown = [];
  try {
    orderedIds = JSON.parse(String(raw || '[]'));
  } catch {
    return { ok: false, error: 'Invalid ordering.' };
  }

  const parsed = categoryReorderSchema.safeParse({ orderedIds });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error) };
  }

  const supabase = createClient();
  for (const [index, id] of parsed.data.orderedIds.entries()) {
    const { error } = await supabase
      .from('ambulance_categories')
      .update({ sort_order: index + 1 })
      .eq('id', id);
    if (error) return { ok: false, error: 'Could not save the new order.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'reorder',
    entityType: 'ambulance_category',
    changes: asJson({ orderedIds: parsed.data.orderedIds })
  });
  refreshCategoryPages();
  return { ok: true, message: withAuditWarning('Order saved.', auditWarning), auditWarning };
}
