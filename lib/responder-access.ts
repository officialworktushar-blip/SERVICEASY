export const responderPaths = {
  login: '/responder/login',
  register: '/responder/register',
  home: '/responder'
} as const;

const responderPublicPaths = new Set<string>([responderPaths.login, responderPaths.register]);

export function isResponderPublicPath(pathname: string): boolean {
  return responderPublicPaths.has(pathname);
}

/**
 * Driver accounts (vendor-created logins) have no approval workflow of their
 * own, so every authenticated responder-role user lands on the driver home.
 */
export function responderHomePath(): string {
  return responderPaths.home;
}

/**
 * Returns the path to redirect to, or null when the path is allowed.
 * Driver pages perform their own ambulance-assignment checks.
 */
export function responderAccessRedirect(_pathname: string): string | null {
  return null;
}
