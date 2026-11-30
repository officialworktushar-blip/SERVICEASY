import { z } from 'zod';
import type { AmbulanceCategory } from '@/lib/supabase/types';
import type { PickedLocation } from '@/src/components/map';
import type { FareBreakdown } from '@/src/lib/fare';

export type BookingCategory = Pick<
  AmbulanceCategory,
  'id' | 'name' | 'description' | 'icon' | 'base_price' | 'per_km_price' | 'is_enquiry_only'
>;

export type NearbyHospital = {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  type: string;
  emergency_available: boolean;
  lat: number;
  lng: number;
  distance_km: number;
};

export type BookingContact = {
  customerName: string;
  customerPhone: string;
  relationship: 'self' | 'family' | 'friend' | 'colleague' | 'other';
  conditionNote: string;
};

export type BookingEnquiry = {
  name: string;
  phone: string;
  details: string;
};

export type BookingQuoteView = FareBreakdown & {
  pickupText: string;
  destinationText: string;
  hospitalName: string | null;
};

export type BookingDraft = {
  currentStep: number;
  pickup: PickedLocation;
  categoryId: string;
  enquiry: BookingEnquiry;
  hospitalId: string | null;
  hospitalName: string | null;
  manualDestination: PickedLocation;
  contact: BookingContact;
  quote: BookingQuoteView | null;
  bookingId: string | null;
  trackingToken: string | null;
};

export const emptyBookingDraft: BookingDraft = {
  currentStep: 1,
  pickup: { lat: null, lng: null, address: '' },
  categoryId: '',
  enquiry: { name: '', phone: '', details: '' },
  hospitalId: null,
  hospitalName: null,
  manualDestination: { lat: null, lng: null, address: '' },
  contact: { customerName: '', customerPhone: '', relationship: 'self', conditionNote: '' },
  quote: null,
  bookingId: null,
  trackingToken: null
};

export const nearbyHospitalSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
  phone: z.string().nullable(),
  type: z.string(),
  emergency_available: z.boolean(),
  lat: z.number(),
  lng: z.number(),
  distance_km: z.number()
});

export const bookingQuoteViewSchema = z.object({
  distanceKm: z.number(),
  basePrice: z.number(),
  perKmPrice: z.number(),
  distanceCharge: z.number(),
  estimatedFare: z.number(),
  bookingFee: z.number(),
  totalEstimate: z.number(),
  pickupText: z.string(),
  destinationText: z.string(),
  hospitalName: z.string().nullable()
});

const savedPickedLocationSchema = z.object({
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  address: z.string().optional()
});

export const savedBookingDraftSchema = z.object({
  currentStep: z.number().optional(),
  pickup: savedPickedLocationSchema.optional(),
  categoryId: z.string().optional(),
  enquiry: z
    .object({ name: z.string(), phone: z.string(), details: z.string() })
    .partial()
    .optional(),
  hospitalId: z.string().nullable().optional(),
  hospitalName: z.string().nullable().optional(),
  manualDestination: savedPickedLocationSchema.optional(),
  contact: z
    .object({
      customerName: z.string(),
      customerPhone: z.string(),
      relationship: z.enum(['self', 'family', 'friend', 'colleague', 'other']),
      conditionNote: z.string()
    })
    .partial()
    .optional(),
  quote: bookingQuoteViewSchema.nullable().optional(),
  bookingId: z.string().nullable().optional(),
  trackingToken: z.string().nullable().optional()
});
