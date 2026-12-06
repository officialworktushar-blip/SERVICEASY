import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/lib/supabase/types';

export const publicHospitalSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  address: z.string(),
  phone: z.coerce.string().nullable(),
  type: z.string(),
  emergency_available: z.boolean(),
  lat: z.coerce.number().nullish().transform((value) => value ?? null),
  lng: z.coerce.number().nullish().transform((value) => value ?? null)
});

export type PublicHospital = z.infer<typeof publicHospitalSchema>;

export const publicHospitalsSchema = z.array(publicHospitalSchema);

export type PublicHospitalError = {
  step: 'rpc' | 'table_fallback';
  message: string;
  code: string | null;
  details: string | null;
  hint: string | null;
};

export type PublicHospitalsResult = {
  hospitals: PublicHospital[];
  error: PublicHospitalError | null;
};

/** Parse rows with a zod array schema; fall back to per-row parsing so a single bad row cannot empty the directory. */
export function parsePublicHospitals(value: unknown): PublicHospital[] {
  const batch = publicHospitalsSchema.safeParse(value);
  if (batch.success) return batch.data;
  if (!Array.isArray(value)) return [];
  const hospitals: PublicHospital[] = [];
  for (const row of value) {
    const parsed = publicHospitalSchema.safeParse(row);
    if (parsed.success) {
      hospitals.push(parsed.data);
    } else {
      console.error('Skipping invalid hospital row', row);
    }
  }
  return hospitals;
}

function toErrorInfo(
  step: PublicHospitalError['step'],
  error: { message: string; code?: string | null; details?: string | null; hint?: string | null }
): PublicHospitalError {
  return {
    step,
    message: error.message,
    code: error.code ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null
  };
}

function logLoadError(step: PublicHospitalError['step'], error: PublicHospitalError) {
  console.error(`Public hospitals load failed at step "${step}"`, {
    message: error.message,
    code: error.code,
    details: error.details,
    hint: error.hint
  });
}

/**
 * Load the public hospital directory.
 * Primary path: get_public_hospitals() RPC (includes PostGIS-derived coords).
 * Fallback path: direct read of active hospital rows without coordinates so the
 * directory still renders ("Location not set", no map markers) when the RPC is
 * missing or failing. `error` is only set when BOTH paths fail.
 */
export async function loadPublicHospitals(
  supabase: SupabaseClient<Database>
): Promise<PublicHospitalsResult> {
  try {
    const { data, error } = await supabase.rpc('get_public_hospitals');
    if (error) {
      logLoadError('rpc', toErrorInfo('rpc', error));
    } else {
      const hospitals = parsePublicHospitals(data);
      const rawCount = Array.isArray(data) ? data.length : -1;
      if (rawCount === 0 || (rawCount > 0 && hospitals.length > 0)) {
        return { hospitals, error: null };
      }
      logLoadError('rpc', {
        step: 'rpc',
        message:
          rawCount < 0
            ? 'RPC returned a non-array payload'
            : `RPC returned ${rawCount} row(s) but none matched the expected schema`,
        code: null,
        details: null,
        hint: null
      });
    }
  } catch (error) {
    logLoadError('rpc', {
      step: 'rpc',
      message: error instanceof Error ? error.message : String(error),
      code: null,
      details: null,
      hint: null
    });
  }

  try {
    const { data, error } = await supabase
      .from('hospitals')
      .select('id, name, address, phone, type, emergency_available, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) {
      const info = toErrorInfo('table_fallback', error);
      logLoadError('table_fallback', info);
      return { hospitals: [], error: info };
    }

    return { hospitals: parsePublicHospitals(data ?? []), error: null };
  } catch (error) {
    const info: PublicHospitalError = {
      step: 'table_fallback',
      message: error instanceof Error ? error.message : String(error),
      code: null,
      details: null,
      hint: null
    };
    logLoadError('table_fallback', info);
    return { hospitals: [], error: info };
  }
}
