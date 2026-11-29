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
  destinationLat: z.number().min(-90).max(90).optional().nullable(),
  destinationLng: z.number().min(-180).max(180).optional().nullable()
});

export const bookingCreateSchema = quoteSchema.extend({
  customerName: z.string().trim().min(2).max(80),
  customerPhone: phoneSchema,
  pickupAddress: z.string().trim().min(5).max(300),
  destinationText: z.string().trim().min(2).max(300)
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
  accuracy: z.number().min(0).max(10000).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  speed: z.number().min(0).max(200).nullable().optional()
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(5).max(500),
  icon: z.string().trim().min(1).max(40),
  basePrice: z.number().min(0).max(1000000),
  perKmPrice: z.number().min(0).max(100000),
  isActive: z.boolean().default(true),
  isEnquiryOnly: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0)
});

export const hospitalSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(300),
  phone: phoneSchema.optional().nullable(),
  type: z.string().trim().min(2).max(80),
  emergencyAvailable: z.boolean().default(true),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isActive: z.boolean().default(true)
});

export const ambulanceSchema = z.object({
  vehicleNumber: z.string().trim().min(4).max(30),
  categoryId: z.string().uuid(),
  responderId: z.string().uuid().optional().nullable(),
  stationAddress: z.string().trim().max(300).optional().nullable(),
  stationLat: z.number().min(-90).max(90),
  stationLng: z.number().min(-180).max(180),
  isActive: z.boolean().default(true)
});

export const responderUpdateSchema = z.object({
  approvalStatus: z.enum(['pending', 'approved', 'rejected', 'suspended']).optional(),
  status: z.enum(['offline', 'available', 'busy']).optional(),
  licenseNo: z.string().trim().max(40).optional().nullable(),
  documents: z.record(z.string(), z.unknown()).optional(),
  categoryId: z.string().uuid().optional().nullable(),
  vehicleNumber: z.string().trim().min(4).max(30).optional()
});

export const settingsSchema = z.object({
  bookingFee: z.number().min(0).max(100000),
  radiiKm: z.array(z.number().int().min(1).max(200)).min(1).max(6),
  expandEverySeconds: z.number().int().min(15).max(600),
  notifyCount: z.number().int().min(1).max(30),
  acceptTimeoutSeconds: z.number().int().min(15).max(900),
  supportPhone: phoneSchema
});

export const paymentOrderSchema = z.object({
  bookingId: z.string().uuid()
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address')
    .email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
  role: z.enum(['admin', 'responder', 'customer']).optional(),
  next: z.string().optional()
});

export const responderRegisterSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Enter your full name')
    .max(80, 'Name is too long'),
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address')
    .email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters for your password')
    .max(72, 'Password is too long'),
  vehicleNumber: z
    .string()
    .trim()
    .min(4, 'Enter a valid vehicle number')
    .max(30, 'Vehicle number is too long'),
  categoryId: z.string().uuid('Select an ambulance category'),
  licenseNo: z
    .string()
    .trim()
    .min(3, 'Enter your driving license number')
    .max(40, 'License number is too long')
});

export function zodMessage(error: z.ZodError) {
  return error.issues[0]?.message || 'Invalid input';
}

export function zodFieldErrors(error: z.ZodError) {
  const errors: Record<string, string> = {};
  error.issues.forEach((issue) => {
    const key = String(issue.path[0] ?? 'form');
    if (!errors[key]) errors[key] = issue.message;
  });
  return errors;
}
