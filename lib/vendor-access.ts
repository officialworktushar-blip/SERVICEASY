import type { ApprovalStatus } from '@/lib/enums';

export const vendorPaths = {
  login: '/vendor/login',
  register: '/vendor/register',
  home: '/vendor',
  profile: '/vendor/profile',
  pending: '/vendor/pending',
  rejected: '/vendor/rejected',
  suspended: '/vendor/suspended',
  ambulances: '/vendor/ambulances',
  bookings: '/vendor/bookings'
} as const;

const vendorPublicPaths = new Set<string>([vendorPaths.login, vendorPaths.register]);
const vendorStatusPaths = new Set<string>([
  vendorPaths.pending,
  vendorPaths.rejected,
  vendorPaths.suspended
]);

export function isVendorPublicPath(pathname: string): boolean {
  return vendorPublicPaths.has(pathname);
}

export function isVendorStatusPath(pathname: string): boolean {
  return vendorStatusPaths.has(pathname);
}

export function isVendorProfilePath(pathname: string): boolean {
  return pathname === vendorPaths.profile || pathname.startsWith(`${vendorPaths.profile}/`);
}

export function vendorHomePath(approvalStatus: ApprovalStatus | null | undefined): string {
  switch (approvalStatus ?? 'pending') {
    case 'approved':
      return vendorPaths.home;
    case 'rejected':
      return vendorPaths.rejected;
    case 'suspended':
      return vendorPaths.suspended;
    default:
      return vendorPaths.profile;
  }
}

export function vendorAccessRedirect(
  pathname: string,
  approvalStatus: ApprovalStatus | null | undefined
): string | null {
  const approval = approvalStatus ?? 'pending';

  if (approval === 'approved') {
    return isVendorStatusPath(pathname) ? vendorPaths.home : null;
  }

  if (approval === 'pending') {
    if (isVendorProfilePath(pathname) || pathname === vendorPaths.pending) return null;
    return vendorPaths.profile;
  }

  if (approval === 'rejected') {
    if (pathname === vendorPaths.rejected || isVendorProfilePath(pathname)) return null;
    return vendorPaths.rejected;
  }

  return pathname === vendorPaths.suspended ? null : vendorPaths.suspended;
}
