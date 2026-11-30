'use client';

import { useEffect, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createCategoryAction,
  deleteCategoryAction,
  reorderCategoriesAction,
  updateCategoryAction
} from '@/app/admin/categories/actions';
import { PageHeader } from '@/components/shared/state';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import type { AmbulanceCategory } from '@/lib/supabase/types';
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

type FormState = {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  basePrice: string;
  perKmPrice: string;
  sortOrder: string;
  isActive: boolean;
  isEnquiryOnly: boolean;
};

const emptyForm: FormState = {
  id: '',
  name: '',
  slug: '',
  description: '',
  icon: 'ambulance',
  basePrice: '0',
  perKmPrice: '0',
  sortOrder: '0',
  isActive: true,
  isEnquiryOnly: false
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function reordered(items: AmbulanceCategory[], fromId: string, toId: string) {
  const copy = [...items];
  const from = copy.findIndex((item) => item.id === fromId);
  const to = copy.findIndex((item) => item.id === toId);
  if (from < 0 || to < 0) return items;
  const moved = copy.splice(from, 1)[0];
  if (!moved) return items;
  copy.splice(to, 0, moved);
  return copy.map((item, index) => ({ ...item, sort_order: index + 1 }));
}

export function CategoriesManager({ categories }: { categories: AmbulanceCategory[] }) {
  const router = useRouter();
  const [items, setItems] = useState(categories);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => setItems(categories), [categories]);

  function openCreate() {
    setForm(emptyForm);
    setError(null);
    setFieldErrors({});
    setDialogOpen(true);
  }

  function openEdit(item: AmbulanceCategory) {
    setForm({
      id: item.id,
      name: item.name,
      slug: item.slug,
      description: item.description,
      icon: item.icon,
      basePrice: String(item.base_price),
      perKmPrice: String(item.per_km_price),
      sortOrder: String(item.sort_order),
      isActive: item.is_active,
      isEnquiryOnly: item.is_enquiry_only
    });
    setError(null);
    setFieldErrors({});
    setDialogOpen(true);
  }

  function buildFormData() {
    const data = new FormData();
    data.set('id', form.id);
    data.set('name', form.name);
    data.set('slug', form.slug);
    data.set('description', form.description);
    data.set('icon', form.icon);
    data.set('basePrice', form.basePrice);
    data.set('perKmPrice', form.perKmPrice);
    data.set('sortOrder', form.sortOrder);
    data.set('isActive', form.isActive ? 'on' : 'off');
    data.set('isEnquiryOnly', form.isEnquiryOnly ? 'on' : 'off');
    return data;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    const payload = {
      id: form.id || undefined,
      name: form.name,
      slug: form.slug,
      description: form.description,
      icon: form.icon,
      basePrice: Number(form.basePrice),
      perKmPrice: Number(form.perKmPrice),
      isActive: form.isActive,
      isEnquiryOnly: form.isEnquiryOnly,
      sortOrder: Number(form.sortOrder)
    };
    const parsed = form.id ? categoryUpdateSchema.safeParse(payload) : categoryCreateSchema.safeParse(payload);
    if (!parsed.success) {
      setError(zodMessage(parsed.error));
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }

    const data = buildFormData();
    startTransition(async () => {
      try {
        const result = form.id ? await updateCategoryAction(data) : await createCategoryAction(data);
        if (!result.ok) {
          setError(result.error || 'Could not save the category.');
          setFieldErrors(result.fieldErrors || {});
          return;
        }
        setDialogOpen(false);
        setForm(emptyForm);
        if (result.auditWarning && result.message) setError(result.message);
        router.refresh();
      } catch {
        setError('Could not save the category. Please try again.');
      }
    });
  }

  function commitOrder(list: AmbulanceCategory[]) {
    const data = new FormData();
    data.set('orderedIds', JSON.stringify(list.map((item) => item.id)));
    startTransition(async () => {
      try {
        const result = await reorderCategoriesAction(data);
        if (!result.ok) setError(result.error || 'Could not save the order.');
        else {
          if (result.auditWarning && result.message) setError(result.message);
          router.refresh();
        }
      } catch {
        setError('Could not save the order. Please try again.');
      }
    });
  }

  function handleDrop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const next = reordered(items, dragId, targetId);
    setItems(next);
    setDragId(null);
    commitOrder(next);
  }

  function updateSortOrder(id: string, value: string) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, sort_order: Number(value) || 0 } : item))
    );
  }

  function commitSortOrder() {
    const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    if (sorted.some((item, index) => item.sort_order !== index + 1)) {
      setItems(sorted.map((item, index) => ({ ...item, sort_order: index + 1 })));
    }
    commitOrder(sorted);
  }

  function confirmDelete() {
    if (!deleteId) return;
    const data = new FormData();
    data.set('id', deleteId);
    startTransition(async () => {
      try {
        const result = await deleteCategoryAction(data);
        if (!result.ok) {
          setError(result.error || 'Could not delete the category.');
          setDeleteId(null);
          return;
        }
        setDeleteId(null);
        if (result.auditWarning && result.message) setError(result.message);
        router.refresh();
      } catch {
        setError('Could not delete the category. Please try again.');
        setDeleteId(null);
      }
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Categories"
        description="Manage service types, pricing and display order. Drag rows or edit the order number."
        action={
          <Button variant="emergency" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add category
          </Button>
        }
      />

      {error && !dialogOpen && (
        <Alert variant="emergency">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="rounded-lg border border-navy-100 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead>Order</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Prices</TableHead>
              <TableHead>Flags</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow
                key={item.id}
                draggable
                onDragStart={() => setDragId(item.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => handleDrop(item.id)}
              >
                <TableCell className="cursor-grab text-navy-300">
                  <GripVertical className="h-4 w-4" />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={0}
                    className="h-9 w-20"
                    value={item.sort_order}
                    onChange={(event) => updateSortOrder(item.id, event.target.value)}
                    onBlur={commitSortOrder}
                  />
                </TableCell>
                <TableCell className="font-semibold">{item.name}</TableCell>
                <TableCell className="text-navy-500">{item.slug}</TableCell>
                <TableCell>
                  <span className="block text-sm">Base: {item.base_price}</span>
                  <span className="block text-xs text-navy-400">Per km: {item.per_km_price}</span>
                </TableCell>
                <TableCell>
                  <span className="block text-xs">{item.is_active ? 'Active' : 'Inactive'}</span>
                  {item.is_enquiry_only && <span className="block text-xs text-emergency">Enquiry only</span>}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setDeleteId(item.id)} aria-label={`Delete ${item.name}`}>
                      <Trash2 className="h-4 w-4 text-emergency" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit category' : 'Add category'}</DialogTitle>
            <DialogDescription>Set pricing, visibility and display order.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <Alert variant="emergency">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category-name">Name</Label>
                <Input
                  id="category-name"
                  value={form.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setForm((current) => ({
                      ...current,
                      name,
                      slug: current.id ? current.slug : slugify(name)
                    }));
                  }}
                />
                {fieldErrors.name && <p className="text-xs text-emergency-700">{fieldErrors.name}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-slug">Slug</Label>
                <Input
                  id="category-slug"
                  value={form.slug}
                  onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
                />
                {fieldErrors.slug && <p className="text-xs text-emergency-700">{fieldErrors.slug}</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="category-description">Description</Label>
              <Textarea
                id="category-description"
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              />
              {fieldErrors.description && <p className="text-xs text-emergency-700">{fieldErrors.description}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category-icon">Icon name</Label>
                <Input
                  id="category-icon"
                  value={form.icon}
                  onChange={(event) => setForm((current) => ({ ...current, icon: event.target.value }))}
                />
                {fieldErrors.icon && <p className="text-xs text-emergency-700">{fieldErrors.icon}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-order">Sort order</Label>
                <Input
                  id="category-order"
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))}
                />
                {fieldErrors.sortOrder && <p className="text-xs text-emergency-700">{fieldErrors.sortOrder}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-base">Base price</Label>
                <Input
                  id="category-base"
                  type="number"
                  min={0}
                  step="1"
                  value={form.basePrice}
                  onChange={(event) => setForm((current) => ({ ...current, basePrice: event.target.value }))}
                />
                {fieldErrors.basePrice && <p className="text-xs text-emergency-700">{fieldErrors.basePrice}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-per-km">Per km price</Label>
                <Input
                  id="category-per-km"
                  type="number"
                  min={0}
                  step="1"
                  value={form.perKmPrice}
                  onChange={(event) => setForm((current) => ({ ...current, perKmPrice: event.target.value }))}
                />
                {fieldErrors.perKmPrice && <p className="text-xs text-emergency-700">{fieldErrors.perKmPrice}</p>}
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.isActive}
                  onCheckedChange={(checked) => setForm((current) => ({ ...current, isActive: checked === true }))}
                />
                Active and bookable
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.isEnquiryOnly}
                  onCheckedChange={(checked) => setForm((current) => ({ ...current, isEnquiryOnly: checked === true }))}
                />
                Enquiry only
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emergency" disabled={pending}>
                {pending ? 'Saving…' : 'Save category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteId)} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete category?</DialogTitle>
            <DialogDescription>This cannot be undone. Categories in use may not be deletable.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
            <Button variant="emergency" onClick={confirmDelete} disabled={pending}>
              {pending ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
