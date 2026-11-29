import type { Json } from '@/lib/supabase/types';

export function inrToPaise(amountInr: number) {
  return Math.round(amountInr * 100);
}

export function paiseToInr(amountPaise: number) {
  return Math.round(amountPaise) / 100;
}

export function mergePaymentRaw(raw: Json | null, patch: Record<string, Json>): Json {
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return { ...base, ...patch } as Json;
}
