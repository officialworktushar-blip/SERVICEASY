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
