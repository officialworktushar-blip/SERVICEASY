import { z } from 'zod';

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{10,15}$/, 'Enter a valid phone number');

export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

export const otpRequestSchema = z.object({
  phone: phoneSchema,
  fullName: z.string().trim().min(2).max(80).optional()
});

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  token: z.string().trim().min(4).max(10),
  fullName: z.string().trim().min(2).max(80).optional()
});

export const quoteSchema = z.object({
  categoryId: z.string().uuid(),
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  hospitalId: z.string().uuid().optional().nullable(),
  hospitalLat: z.number().min(-90).max(90).optional().nullable(),
  hospitalLng: z.number().min(-180).max(180).optional().nullable()
});

export const bookingCreateSchema = quoteSchema.extend({
  customerName: z.string().trim().min(2).max(80),
  customerPhone: phoneSchema,
  pickupAddress: z.string().trim().min(5).max(300),
  hospitalName: z.string().trim().min(2).max(160),
  hospitalAddress: z.string().trim().max(300).optional().nullable()
});

export const bookingStatusSchema = z.object({
  status: z.enum([
    'searching',
    'accepted',
    'on_the_way',
    'arrived',
    'picked_up',
    'completed',
    'cancelled'
  ]),
  reason: z.string().trim().max(300).optional()
});

export const responderLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(10000).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  speedMps: z.number().min(0).max(200).nullable().optional()
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(5).max(500),
  icon: z.string().trim().min(1).max(40),
  basePrice: z.number().min(0).max(1000000),
  perKmRate: z.number().min(0).max(100000),
  active: z.boolean().default(true),
  enquiryOnly: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0)
});

export const hospitalSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(300),
  phone: phoneSchema.optional().nullable(),
  type: z.string().trim().min(2).max(80),
  emergencyAvailable: z.boolean().default(true),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

export const ambulanceSchema = z.object({
  vehicleNumber: z.string().trim().min(4).max(30),
  categoryId: z.string().uuid(),
  responderId: z.string().uuid().optional().nullable(),
  baseLat: z.number().min(-90).max(90),
  baseLng: z.number().min(-180).max(180),
  disabled: z.boolean().default(false)
});

export const responderUpdateSchema = z.object({
  approved: z.boolean().optional(),
  suspended: z.boolean().optional(),
  documentsStatus: z.enum(['pending', 'verified', 'rejected']).optional(),
  categoryId: z.string().uuid().optional(),
  vehicleNumber: z.string().trim().min(4).max(30).optional()
});

export const settingsSchema = z.object({
  bookingFee: z.number().min(0).max(100000),
  searchRadiiKm: z.array(z.number().int().min(1).max(200)).min(1).max(6),
  respondersNotified: z.number().int().min(1).max(30),
  searchRoundSeconds: z.number().int().min(15).max(600),
  requestTimeoutSeconds: z.number().int().min(15).max(900),
  maxSearchRounds: z.number().int().min(1).max(10),
  supportPhone: phoneSchema
});

export function zodMessage(error: z.ZodError) {
  return error.issues[0]?.message || 'Invalid input';
}
