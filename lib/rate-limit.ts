import { createAdminClient } from '@/lib/supabase/admin';

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

const localBuckets = new Map<string, { count: number; windowStart: number }>();

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc('consume_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds
    });
    if (!error) {
      return {
        allowed: Boolean(data),
        remaining: data ? limit - 1 : 0,
        retryAfterSeconds: windowSeconds
      };
    }
  } catch {}

  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  if (localBuckets.size > 5000) {
    for (const [bucketKey, bucket] of localBuckets) {
      if (now - bucket.windowStart >= windowMs) localBuckets.delete(bucketKey);
    }
  }
  const bucket = localBuckets.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    localBuckets.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: windowSeconds };
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.windowStart + windowMs - now) / 1000))
  };
}

function cleanIp(value: string | null | undefined) {
  const candidate = value?.trim().slice(0, 64) ?? '';
  return /^[0-9a-f.:]+$/i.test(candidate) ? candidate : '';
}

export function clientIp(request: Request) {
  return (
    cleanIp(request.headers.get('x-forwarded-for')?.split(',')[0]) ||
    cleanIp(request.headers.get('x-real-ip')) ||
    'unknown'
  );
}
