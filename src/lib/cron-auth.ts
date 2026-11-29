import { safeEqual } from '@/src/lib/payments/signature';

export function isCronAuthorized(request: Request) {
  if (typeof window !== 'undefined') {
    throw new Error('isCronAuthorized() must only be used on the server');
  }
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
  const header = request.headers.get('x-cron-secret')?.trim() ?? '';

  return Boolean(
    (bearer && safeEqual(bearer, secret)) ||
      (header && safeEqual(header, secret))
  );
}
