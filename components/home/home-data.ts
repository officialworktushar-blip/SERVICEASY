import type { AmbulanceCategory } from '@/lib/supabase/types';

export type HomeCategory = Pick<
  AmbulanceCategory,
  'id' | 'name' | 'slug' | 'description' | 'icon' | 'base_price' | 'per_km_price' | 'is_enquiry_only'
>;

export type HomeHospital = {
  id: string;
  name: string;
  type: string;
  emergency_available: boolean;
  lat: number;
  lng: number;
  address: string;
};

export const FALLBACK_CATEGORIES: HomeCategory[] = [
  { id: 'fallback-bls', name: 'Basic Life Support (BLS)', slug: 'bls', description: 'Oxygen, stretcher and trained paramedic for routine emergencies.', icon: 'heart-pulse', base_price: 499, per_km_price: 12, is_enquiry_only: false },
  { id: 'fallback-als', name: 'Advanced Life Support (ALS)', slug: 'als', description: 'Advanced cardiac care with monitored drugs and equipment.', icon: 'activity', base_price: 899, per_km_price: 16, is_enquiry_only: false },
  { id: 'fallback-icu', name: 'ICU / Ventilator Ambulance', slug: 'icu-ventilator', description: 'Fully equipped ICU with ventilator and critical care support.', icon: 'wind', base_price: 1499, per_km_price: 22, is_enquiry_only: false },
  { id: 'fallback-transport', name: 'Patient Transport', slug: 'patient-transport', description: 'Non-emergency transport for appointments, discharge and transfers.', icon: 'truck', base_price: 399, per_km_price: 10, is_enquiry_only: false },
  { id: 'fallback-neonatal', name: 'Neonatal / Infant Ambulance', slug: 'neonatal-infant', description: 'Temperature-controlled care for newborns and infants.', icon: 'baby', base_price: 1299, per_km_price: 20, is_enquiry_only: false },
  { id: 'fallback-freezer', name: 'Freezer / Mortuary Van', slug: 'freezer-mortuary', description: 'Refrigerated body transport with respectful handling.', icon: 'snowflake', base_price: 1199, per_km_price: 18, is_enquiry_only: false },
  { id: 'fallback-air', name: 'Air Ambulance', slug: 'air-ambulance', description: 'Enquiry-only air evacuation coordination. Our team will call you back.', icon: 'plane', base_price: 0, per_km_price: 0, is_enquiry_only: true }
];
