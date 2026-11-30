import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, titleCase } from '@/lib/utils';
import type { BookingStatus } from '@/lib/supabase/types';

export function PageHeader({
  title,
  description,
  action
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-navy-400">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function MapSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('flex h-full min-h-[280px] w-full items-center justify-center rounded-lg bg-navy-50', className)}>
      <div className="text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-navy-400" />
        <p className="mt-2 text-xs text-navy-400">Loading map…</p>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-emergency" />
      <p className="text-sm text-navy-400">{label}</p>
    </div>
  );
}

export function EmptyState({
  title = 'Nothing here yet',
  description,
  action
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-navy-200 bg-surface/60 p-8 text-center">
      <Inbox className="h-8 w-8 text-navy-300" />
      <h3 className="text-base font-bold">{title}</h3>
      {description && <p className="max-w-sm text-sm text-navy-400">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  retry
}: {
  title?: string;
  description?: string;
  retry?: () => void;
}) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-emergency-200 bg-emergency-50 p-8 text-center">
      <AlertTriangle className="h-8 w-8 text-emergency" />
      <h3 className="text-base font-bold text-emergency-800">{title}</h3>
      {description && <p className="max-w-sm text-sm text-emergency-700">{description}</p>}
      {retry && (
        <button
          type="button"
          onClick={retry}
          className="mt-3 rounded-md bg-emergency px-4 py-2 text-sm font-semibold text-white"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}

const statusVariant: Record<BookingStatus, 'default' | 'emergency' | 'success' | 'warning' | 'secondary'> = {
  pending_payment: 'warning',
  searching: 'warning',
  accepted: 'default',
  on_the_way: 'default',
  arrived: 'default',
  picked_up: 'default',
  completed: 'success',
  cancelled: 'secondary',
  no_ambulance_found: 'emergency'
};

function isBookingStatus(value: string): value is BookingStatus {
  return Object.prototype.hasOwnProperty.call(statusVariant, value);
}

export function StatusBadge({ status }: { status: BookingStatus | string }) {
  const validStatus = isBookingStatus(status) ? status : null;
  const variant = validStatus ? statusVariant[validStatus] : 'secondary';
  return <Badge variant={variant}>{titleCase(status)}</Badge>;
}

export function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="mb-6 flex items-center gap-2" aria-label={`Step ${current} of ${total}`}>
      {Array.from({ length: total }).map((_, index) => (
        <div
          key={index}
          className={cn(
            'h-1.5 flex-1 rounded-full transition-colors',
            index < current ? 'bg-emergency' : 'bg-navy-100'
          )}
        />
      ))}
      <span className="ml-2 text-xs font-semibold text-navy-400">
        {current}/{total}
      </span>
    </div>
  );
}
