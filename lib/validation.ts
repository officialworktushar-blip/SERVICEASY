import { z } from 'zod';
import {
  ambulanceEquipmentValues,
  approvalStatusValues,
  bookingStatusValues,
  paymentStatusValues,
  requestStatusValues,
  responderStatusValues,
  userRoleValues
} from '@/lib/enums';
import { identityProofSubtypeValues, responderDocumentTypes } from '@/lib/responder-documents';
import * as vendorDocuments from '@/lib/vendor-documents';

export const approvalStatusSchema = z.enum(approvalStatusValues);
export const responderStatusSchema = z.enum(responderStatusValues);
export const bookingStatusSchemaEnum = z.enum(bookingStatusValues);
export const requestStatusSchema = z.enum(requestStatusValues);
export const paymentStatusSchema = z.enum(paymentStatusValues);

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{10,15}$/, 'Enter a valid phone number');

const hospitalPhoneSchema = z
  .string()
  .trim()
  .min(3, 'Enter a valid phone number')
  .max(80, 'Phone number is too long')
  .regex(/^[+()\-.\d\s\/]+$/, 'Enter a valid phone number')
  .refine((value) => (value.match(/\d/g)?.length ?? 0) >= 7, 'Enter a valid phone number');

export const indianPhoneSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.replace(/[\s()-]/g, '') : value),
  z.string().regex(/^(?:\+?91)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number')
);

export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

export const quoteSchema = z.object({
  categoryId: z.string().uuid(),
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  hospitalId: z.string().uuid().optional().nullable(),
  destinationLat: z.number().min(-90).max(90).optional().nullable(),
  destinationLng: z.number().min(-180).max(180).optional().nullable()
});

export const contactDetailsSchema = z.object({
  customerName: z.string().trim().min(2, 'Enter the contact name').max(80),
  customerPhone: indianPhoneSchema,
  relationship: z.enum(['self', 'family', 'friend', 'colleague', 'other']),
  conditionNote: z.string().trim().max(500, 'Keep the note under 500 characters').optional()
});

export const bookingCreateSchema = quoteSchema.extend({
  ...contactDetailsSchema.shape,
  pickupAddress: z.string().trim().min(5).max(300),
  destinationText: z.string().trim().min(2).max(300)
});

export const enquiryCreateSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2, 'Enter your name').max(120),
  phone: indianPhoneSchema,
  details: z.string().trim().min(10, 'Add a few details about your request').max(2000)
});

export const trackingTokenSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{16,64}$/i, 'Invalid tracking token');

export const bookingStatusSchema = z.object({
  status: bookingStatusSchemaEnum,
  reason: z.string().trim().max(300).optional()
});

export const responderLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(10000).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  speed: z.number().min(0).max(200).nullable().optional()
});

export const tripStatusUpdateSchema = z.object({
  status: z.enum(['on_the_way', 'arrived', 'picked_up', 'completed', 'cancelled'])
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(5).max(500),
  icon: z.string().trim().min(1).max(40),
  basePrice: z.number({ invalid_type_error: 'Enter a valid base price' }).min(0).max(1000000),
  perKmPrice: z.number({ invalid_type_error: 'Enter a valid per km price' }).min(0).max(100000),
  isActive: z.boolean().default(true),
  isEnquiryOnly: z.boolean().default(false),
  sortOrder: z.number({ invalid_type_error: 'Enter a valid sort order' }).int().min(0).max(999).default(0)
});

export const hospitalSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(300),
  phone: hospitalPhoneSchema.optional().nullable(),
  type: z.string().trim().min(2).max(80),
  emergencyAvailable: z.boolean().default(true),
  lat: z.number({ invalid_type_error: 'Enter a valid latitude' }).min(-90).max(90),
  lng: z.number({ invalid_type_error: 'Enter a valid longitude' }).min(-180).max(180),
  isActive: z.boolean().default(true)
});

export const ambulanceSchema = z.object({
  vehicleNumber: z
    .string()
    .trim()
    .min(4, 'Enter a vehicle number')
    .max(30, 'Vehicle number is too long'),
  categoryId: z.string().uuid('Select a category'),
  responderId: z.string().uuid().optional().nullable(),
  stationAddress: z.string().trim().max(300).optional().nullable(),
  stationLat: z.number({ invalid_type_error: 'Place the station on the map' }).min(-90).max(90),
  stationLng: z.number({ invalid_type_error: 'Place the station on the map' }).min(-180).max(180),
  isActive: z.boolean().default(true)
});

export const responderUpdateSchema = z.object({
  approvalStatus: approvalStatusSchema.optional(),
  status: responderStatusSchema.optional(),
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

export const categoryCreateSchema = categorySchema;
export const categoryUpdateSchema = categorySchema.extend({ id: z.string().uuid() });
export const categoryReorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1, 'No categories to reorder')
});

export const settingsMutationSchema = z
  .object({
    bookingFee: z
      .number({ invalid_type_error: 'Enter a valid booking fee' })
      .min(0)
      .max(100000, 'Booking fee is too high'),
    initialRadiusKm: z
      .number({ invalid_type_error: 'Enter a valid radius' })
      .int()
      .min(1)
      .max(200),
    radiusStepKm: z
      .number({ invalid_type_error: 'Enter a valid expansion step' })
      .int()
      .min(1)
      .max(100),
    expandEverySeconds: z
      .number({ invalid_type_error: 'Enter a valid expansion interval' })
      .int()
      .min(15)
      .max(600),
    maxRadiusKm: z
      .number({ invalid_type_error: 'Enter a valid max radius' })
      .int()
      .min(1)
      .max(200),
    notifyCount: z
      .number({ invalid_type_error: 'Enter a valid responder count' })
      .int()
      .min(1)
      .max(30),
    acceptTimeoutSeconds: z
      .number({ invalid_type_error: 'Enter a valid accept timeout' })
      .int()
      .min(15)
      .max(900),
    vendorOfferCount: z
      .number({ invalid_type_error: 'Enter a valid vendor offer count' })
      .int()
      .min(1)
      .max(30),
    vendorOfferTimeoutSeconds: z
      .number({ invalid_type_error: 'Enter a valid vendor offer timeout' })
      .int()
      .min(15)
      .max(900),
    responderStaleTimeoutSeconds: z
      .number({ invalid_type_error: 'Enter a valid stale timeout' })
      .int()
      .min(15)
      .max(600),
    supportPhone: phoneSchema
  })
  .refine((value) => value.maxRadiusKm >= value.initialRadiusKm, {
    path: ['maxRadiusKm'],
    message: 'Max radius must be at least the initial radius'
  });

export const hospitalCreateSchema = hospitalSchema;
export const hospitalUpdateSchema = hospitalSchema.extend({ id: z.string().uuid() });

const csvBoolean = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  const text = String(value ?? '').trim().toLowerCase();
  if (text === 'true' || text === 'yes' || text === '1') return true;
  if (text === 'false' || text === 'no' || text === '0') return false;
  return value;
}, z.boolean({ invalid_type_error: 'Use true or false' }));

const csvLatitude = z.preprocess(
  (value) => (value === '' || value == null ? Number.NaN : Number(value)),
  z.number({ invalid_type_error: 'Invalid latitude' }).min(-90).max(90)
);

const csvLongitude = z.preprocess(
  (value) => (value === '' || value == null ? Number.NaN : Number(value)),
  z.number({ invalid_type_error: 'Invalid longitude' }).min(-180).max(180)
);

export const hospitalImportRowSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(160),
  address: z.string().trim().min(5, 'Address is required').max(300),
  phone: z.preprocess((value) => {
    const text = typeof value === 'string' ? value.trim() : value;
    if (text == null || text === '') return null;
    if (typeof text === 'string' && (/^not verified$/i.test(text) || text === '—' || text === '-')) return null;
    return text;
  }, hospitalPhoneSchema.nullable().optional()),
  type: z.string().trim().min(2, 'Type is required').max(80),
  emergencyAvailable: csvBoolean,
  lat: csvLatitude,
  lng: csvLongitude,
  isActive: csvBoolean
});

export const ambulanceCreateSchema = ambulanceSchema;
export const ambulanceUpdateSchema = ambulanceSchema.extend({ id: z.string().uuid() });
export const ambulanceToggleSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean()
});

export const documentTypeSchema = z.enum(responderDocumentTypes);

export const responderIdSchema = z.object({
  responderId: z.string().uuid()
});

export const responderRejectionSchema = responderIdSchema.extend({
  reason: z.string().trim().min(3).max(300)
});

export const responderDocumentUploadSchema = z
  .object({
    documentType: documentTypeSchema,
    subtype: z.enum(identityProofSubtypeValues).optional()
  })
  .refine((value) => value.documentType !== 'identity_proof' || Boolean(value.subtype), {
    path: ['subtype'],
    message: 'Select Aadhaar Card or PAN Card'
  });

export const documentVerificationSchema = z
  .object({
    responderId: z.string().uuid(),
    documentType: documentTypeSchema,
    status: z.enum(['verified', 'rejected']),
    reason: z.string().trim().min(3).max(300).optional()
  })
  .refine((value) => value.status !== 'rejected' || Boolean(value.reason), {
    path: ['reason'],
    message: 'Enter a rejection reason'
  });

export const responderProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(80, 'Name is too long'),
  phone: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    phoneSchema.nullable()
  ),
  vehicleNumber: z
    .string()
    .trim()
    .min(4, 'Enter a valid vehicle number')
    .max(30, 'Vehicle number is too long'),
  licenseNo: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().min(3, 'Enter a valid license number').max(40, 'License number is too long').nullable()
  )
});

export const paymentOrderCreateSchema = z.object({
  trackingToken: trackingTokenSchema
});

export const paymentVerifySchema = z.object({
  trackingToken: trackingTokenSchema,
  razorpay_order_id: z
    .string()
    .trim()
    .regex(/^order_[A-Za-z0-9]+$/, 'Invalid Razorpay order id'),
  razorpay_payment_id: z
    .string()
    .trim()
    .regex(/^pay_[A-Za-z0-9]+$/, 'Invalid Razorpay payment id'),
  razorpay_signature: z.string().trim().regex(/^[a-f0-9]{64}$/, 'Invalid payment signature')
});

export const refundCreateSchema = z.object({
  paymentId: z.string().trim().regex(/^pay_[A-Za-z0-9]+$/, 'Invalid Razorpay payment id'),
  amount: z
    .number()
    .positive()
    .max(100000)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001, 'Amount can have at most two decimals'),
  reason: z.string().trim().min(3).max(300),
  idempotencyKey: z
    .string()
    .trim()
    .min(8)
    .max(120)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional()
});

export const noAmbulanceRefundSchema = z.object({
  bookingId: z.string().uuid(),
  reason: z.string().trim().min(3).max(300).default('No ambulance found')
});

export const adminBookingAssignSchema = z.object({
  bookingId: z.string().uuid(),
  ambulanceId: z.string().uuid(),
  mode: z.enum(['assign', 'reassign']).default('assign')
});

export const adminBookingCancelSchema = z.object({
  bookingId: z.string().uuid(),
  reason: z.string().trim().min(3).max(300)
});

export const adminRefundSchema = refundCreateSchema.extend({
  bookingId: z.string().uuid()
});

function isCalendarDate(value: string | undefined) {
  if (!value) return true;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export const adminAuditQuerySchema = z
  .object({
    action: z.string().trim().max(60).optional(),
    entityType: z.string().trim().max(60).optional(),
    from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    q: z.string().trim().max(120).optional()
  })
  .refine((value) => isCalendarDate(value.from), {
    path: ['from'],
    message: 'Enter a valid from date'
  })
  .refine((value) => isCalendarDate(value.to), {
    path: ['to'],
    message: 'Enter a valid to date'
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ['to'],
    message: 'To date must be after from date'
  });

export const adminPaymentExportQuerySchema = z
  .object({
    from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    limit: z.coerce.number().int().min(1).max(5000).default(1000)
  })
  .refine((value) => isCalendarDate(value.from), {
    path: ['from'],
    message: 'Enter a valid from date'
  })
  .refine((value) => isCalendarDate(value.to), {
    path: ['to'],
    message: 'Enter a valid to date'
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ['to'],
    message: 'To date must be after from date'
  });

export const razorpayOrderResponseSchema = z
  .object({
    id: z.string().regex(/^order_[A-Za-z0-9]+$/, 'Invalid Razorpay order id'),
    amount: z.coerce.number().int().positive(),
    currency: z.string().min(3),
    status: z.string().optional()
  })
  .passthrough();

export const razorpayRefundResponseSchema = z
  .object({
    id: z.string().min(1),
    payment_id: z.string().min(1),
    amount: z.coerce.number().nonnegative().optional(),
    status: z.enum(['pending', 'processed', 'failed'])
  })
  .passthrough();

export const razorpayPaymentEntitySchema = z
  .object({
    id: z.string().regex(/^pay_[A-Za-z0-9]+$/, 'Invalid Razorpay payment id'),
    order_id: z.string().regex(/^order_[A-Za-z0-9]+$/, 'Invalid Razorpay order id'),
    amount: z.number().int().positive(),
    status: z.string().min(1),
    error_code: z.string().nullable().optional(),
    error_description: z.string().nullable().optional()
  })
  .passthrough();

export const razorpayRefundEntitySchema = z
  .object({
    id: z.string().regex(/^rfnd_[A-Za-z0-9]+$/, 'Invalid Razorpay refund id'),
    payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/, 'Invalid Razorpay payment id'),
    amount: z.number().int().nonnegative(),
    status: z.literal('processed')
  })
  .passthrough();

const razorpayPaymentCapturedEventSchema = z
  .object({
    event: z.literal('payment.captured'),
    payload: z.object({
      payment: z.object({ entity: razorpayPaymentEntitySchema.extend({ status: z.literal('captured') }) }).passthrough()
    })
  })
  .passthrough();

const razorpayPaymentFailedEventSchema = z
  .object({
    event: z.literal('payment.failed'),
    payload: z.object({
      payment: z.object({ entity: razorpayPaymentEntitySchema.extend({ status: z.literal('failed') }) }).passthrough()
    })
  })
  .passthrough();

const razorpayRefundProcessedEventSchema = z
  .object({
    event: z.literal('refund.processed'),
    payload: z.object({
      refund: z.object({ entity: razorpayRefundEntitySchema }).passthrough()
    })
  })
  .passthrough();

export const razorpayWebhookSchema = z.union([
  razorpayPaymentCapturedEventSchema,
  razorpayPaymentFailedEventSchema,
  razorpayRefundProcessedEventSchema
]);

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address')
    .email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
  role: z.enum(userRoleValues).optional(),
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

export const geocodeSearchSchema = z.object({
  q: z.string().trim().min(3, 'Enter at least 3 characters').max(200, 'Search is too long'),
  limit: z.coerce.number().int().min(1).max(10).default(6)
});

export const geocodeReverseSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180)
});

export const indianVehicleNumberSchema = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value.trim().toUpperCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-')
      : value,
  z
    .string()
    .regex(/^[A-Z]{2}-?[0-9]{1,2}-?[A-Z]{0,3}-?[0-9]{1,4}$/, 'Enter a valid Indian vehicle number (e.g. DL-01-AB-1234)')
);

const vendorGstSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid GST number')
    .nullable()
    .optional()
);

export const vendorRegisterSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter your business name').max(160, 'Business name is too long'),
  ownerName: z.string().trim().min(2, 'Enter the owner name').max(120, 'Owner name is too long'),
  phone: indianPhoneSchema,
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters for your password').max(72, 'Password is too long'),
  city: z.string().trim().min(2, 'Enter your city').max(80, 'City is too long'),
  address: z.string().trim().min(5, 'Enter your business address').max(300, 'Address is too long'),
  gstNo: vendorGstSchema
});

export const vendorLocationSchema = z.object({
  lat: z.number({ invalid_type_error: 'Place your business on the map' }).min(-90).max(90),
  lng: z.number({ invalid_type_error: 'Place your business on the map' }).min(-180).max(180),
  address: z.string().trim().min(5, 'Enter your business address').max(300, 'Address is too long')
});

export const vendorProfileUpdateSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter your business name').max(160, 'Business name is too long'),
  ownerName: z.string().trim().min(2, 'Enter the owner name').max(120, 'Owner name is too long'),
  phone: indianPhoneSchema,
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  city: z.string().trim().min(2, 'Enter your city').max(80, 'City is too long'),
  address: z.string().trim().min(5, 'Enter your business address').max(300, 'Address is too long'),
  gstNo: vendorGstSchema,
  location: vendorLocationSchema
});

export const vendorDocumentUploadSchema = z
  .object({
    documentType: z.enum(vendorDocuments.vendorDocumentTypes),
    subtype: z.enum(vendorDocuments.identityProofSubtypeValues).optional()
  })
  .refine((value) => value.documentType !== 'identity_proof' || Boolean(value.subtype), {
    path: ['subtype'],
    message: 'Select Aadhaar Card or PAN Card'
  });

export const vendorAmbulanceCreateSchema = z.object({
  vehicleNumber: indianVehicleNumberSchema,
  categoryId: z.string().uuid('Select a category'),
  model: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().max(80, 'Model is too long').nullable().optional()
  ),
  year: z.preprocess(
    (value) => (value === '' || value == null ? null : Number(value)),
    z
      .number({ invalid_type_error: 'Enter a valid year' })
      .int()
      .min(1980, 'Enter a valid year')
      .max(new Date().getFullYear() + 1, 'Enter a valid year')
      .nullable()
      .optional()
  ),
  equipment: z.array(z.enum(ambulanceEquipmentValues)),
  driverName: z.string().trim().min(2, 'Enter the driver name').max(80, 'Driver name is too long'),
  driverPhone: indianPhoneSchema,
  stationAddress: z.string().trim().min(5, 'Enter the station address').max(300, 'Station address is too long'),
  stationLat: z.number({ invalid_type_error: 'Place the station on the map' }).min(-90).max(90),
  stationLng: z.number({ invalid_type_error: 'Place the station on the map' }).min(-180).max(180)
});

export const vendorAmbulanceUpdateSchema = vendorAmbulanceCreateSchema.extend({
  id: z.string().uuid(),
  isActive: z.boolean()
});

export const vendorIdSchema = z.object({
  vendorId: z.string().uuid()
});

export const vendorRejectionSchema = vendorIdSchema.extend({
  reason: z.string().trim().min(3).max(300)
});

export const vendorDocumentVerificationSchema = z
  .object({
    vendorId: z.string().uuid(),
    documentType: z.enum(vendorDocuments.vendorDocumentTypes),
    status: z.enum(['verified', 'rejected']),
    reason: z.string().trim().min(3).max(300).optional()
  })
  .refine((value) => value.status !== 'rejected' || Boolean(value.reason), {
    path: ['reason'],
    message: 'Enter a rejection reason'
  });

export const adminVendorCreateSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter the business name').max(160, 'Business name is too long'),
  ownerName: z.string().trim().min(2, 'Enter the owner name').max(120, 'Owner name is too long'),
  phone: indianPhoneSchema,
  email: z.string().trim().min(1, 'Enter the email address').email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters for the password').max(72, 'Password is too long').optional(),
  city: z.string().trim().min(2, 'Enter the city').max(80, 'City is too long'),
  address: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().min(5, 'Enter the business address').max(300, 'Address is too long').nullable().optional()
  ),
  gstNo: vendorGstSchema
});

export const ambulanceIdSchema = z.object({
  id: z.string().uuid()
});

export const ambulanceVerificationSchema = z
  .object({
    id: z.string().uuid(),
    decision: z.enum(['approve', 'reject']),
    reason: z.string().trim().min(3).max(300).optional()
  })
  .refine((value) => value.decision !== 'reject' || Boolean(value.reason), {
    path: ['reason'],
    message: 'Enter a rejection reason'
  });

export const ambulanceDocumentUrlSchema = z.object({
  id: z.string().uuid(),
  documentType: z.enum(vendorDocuments.vendorAmbulanceDocumentTypes)
});

export const adminAmbulanceCreateSchema = ambulanceCreateSchema.extend({
  vendorId: z.string().uuid('Select a vendor').nullable()
});

export const adminAmbulanceUpdateSchema = ambulanceUpdateSchema.extend({
  vendorId: z.string().uuid('Select a vendor').nullable()
});

export const vendorAmbulanceAvailabilitySchema = z.object({
  id: z.string().uuid(),
  available: z.boolean()
});

export const vendorAmbulanceDeactivateSchema = z.object({
  id: z.string().uuid()
});

export const vendorBulkAmbulanceRowSchema = z.object({
  vehicleNumber: indianVehicleNumberSchema,
  categoryId: z.string().uuid('Select a valid category'),
  driverName: z.string().trim().min(2, 'Enter the driver name').max(80, 'Driver name is too long'),
  driverPhone: indianPhoneSchema
});

export const vendorBulkAmbulanceImportSchema = z
  .array(vendorBulkAmbulanceRowSchema)
  .min(1, 'Add at least one ambulance')
  .max(500, 'Import up to 500 ambulances at a time');

export const vendorDriverLoginSchema = z.object({
  ambulanceId: z.string().uuid(),
  driverName: z.string().trim().min(2, 'Enter the driver name').max(80, 'Driver name is too long'),
  driverPhone: indianPhoneSchema,
  email: z.string().trim().min(1, 'Enter the driver email address').email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters for the temporary password').max(72, 'Password is too long')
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

export function sanitizeDisplayText(value: string, maxLength = 300) {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}
