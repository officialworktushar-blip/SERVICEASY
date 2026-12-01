import type { ApprovalStatus } from '@/lib/enums';

export const responderPaths = {
  login: '/responder/login',
  register: '/responder/register',
  home: '/responder',
  profile: '/responder/profile',
  pending: '/responder/pending',
  rejected: '/responder/rejected',
  suspended: '/responder/suspended'
} as const;

const responderPublicPaths = new Set<string>([responderPaths.login, responderPaths.register]);
const responderStatusPaths = new Set<string>([
  responderPaths.pending,
  responderPaths.rejected,
  responderPaths.suspended
]);

export function isResponderPublicPath(pathname: string): boolean {
  return responderPublicPaths.has(pathname);
}

export function isResponderStatusPath(pathname: string): boolean {
  return responderStatusPaths.has(pathname);
}

export function isResponderProfilePath(pathname: string): boolean {
  return pathname === responderPaths.profile || pathname.startsWith(`${responderPaths.profile}/`);
}

export function responderHomePath(approvalStatus: ApprovalStatus | null | undefined): string {
  switch (approvalStatus ?? 'pending') {
    case 'approved':
      return responderPaths.home;
    case 'rejected':
      return responderPaths.rejected;
    case 'suspended':
      return responderPaths.suspended;
    default:
      return responderPaths.profile;
  }
}

/**
 * Single source of truth for which /responder paths each approval status may
 * visit. Returns the path to redirect to, or null when the path is allowed.
 */
export function responderAccessRedirect(
  pathname: string,
  approvalStatus: ApprovalStatus | null | undefined
): string | null {
  const approval = approvalStatus ?? 'pending';

  if (approval === 'approved') {
    return isResponderStatusPath(pathname) ? responderPaths.home : null;
  }

  if (approval === 'pending') {
    if (isResponderProfilePath(pathname) || pathname === responderPaths.pending) return null;
    return responderPaths.profile;
  }

  if (approval === 'rejected') {
    if (pathname === responderPaths.rejected || isResponderProfilePath(pathname)) return null;
    return responderPaths.rejected;
  }

  return pathname === responderPaths.suspended ? null : responderPaths.suspended;
}
