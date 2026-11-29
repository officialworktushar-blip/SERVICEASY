import { clientIp, consumeRateLimit, type RateLimitResult } from '@/lib/rate-limit';

export type { RateLimitResult };
export { clientIp };

export function rateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  return consumeRateLimit(key, limit, windowSeconds);
}
