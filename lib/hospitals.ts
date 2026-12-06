import { z } from 'zod';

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

/** Parse RPC rows one-by-one so a single bad row cannot empty the directory. */
export function parsePublicHospitals(value: unknown): PublicHospital[] {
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
