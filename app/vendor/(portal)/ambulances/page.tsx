import type { Metadata } from 'next';
import {
  VendorFleetManager,
  type CategoryOption,
  type VendorAmbulanceView
} from '@/components/vendor/vendor-fleet-manager';
import { requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { defaultVendorLocation } from '@/lib/vendor-location';
import { parseVendorAmbulanceDocuments, parseVendorDocuments } from '@/lib/vendor-documents';

export const metadata: Metadata = { title: 'Fleet' };
export const dynamic = 'force-dynamic';

export default async function VendorAmbulancesPage() {
  const context = await requireVendor();
  const admin = createAdminClient();

  const { data: ambulanceRows, error: ambulanceError } = await admin
    .from('ambulances')
    .select(
      'id, category_id, vehicle_number, model, year, equipment, driver_name, driver_phone, driver_profile_id, verification_status, rejection_reason, availability, is_active, station_address, station_lat, station_lng, documents'
    )
    .eq('vendor_id', context.vendor.id)
    .order('created_at', { ascending: false });

  if (ambulanceError) {
    console.error('[vendor/ambulances] failed to load fleet', {
      step: 'ambulances.select',
      userId: context.user.id,
      vendorId: context.vendor.id,
      message: ambulanceError.message,
      code: errorFieldValue(ambulanceError, 'code'),
      details: errorFieldValue(ambulanceError, 'details')
    });
  }

  const { data: categoryRows, error: categoryError } = await admin
    .from('ambulance_categories')
    .select('id, name')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (categoryError) {
    console.error('[vendor/ambulances] failed to load categories', {
      step: 'ambulance_categories.select',
      message: categoryError.message,
      code: errorFieldValue(categoryError, 'code'),
      details: errorFieldValue(categoryError, 'details')
    });
  }

  const { data: vendorRow, error: vendorError } = await admin
    .from('vendors')
    .select('address, city, documents')
    .eq('id', context.vendor.id)
    .maybeSingle();

  if (vendorError) {
    console.error('[vendor/ambulances] failed to load vendor location', {
      step: 'vendors.select',
      message: vendorError.message,
      code: errorFieldValue(vendorError, 'code')
    });
  }

  const ambulanceIds = (ambulanceRows ?? []).map((row) => row.id);
  const { data: locationRows, error: locationError } = ambulanceIds.length > 0
    ? await admin
        .from('ambulance_locations')
        .select('ambulance_id, updated_at')
        .in('ambulance_id', ambulanceIds)
    : { data: [], error: null };

  if (locationError) {
    console.error('[vendor/ambulances] failed to load locations', {
      step: 'ambulance_locations.select',
      message: locationError.message,
      code: errorFieldValue(locationError, 'code')
    });
  }

  const categoryNames = new Map((categoryRows ?? []).map((category) => [category.id, category.name]));
  const lastLocation = new Map((locationRows ?? []).map((row) => [row.ambulance_id, row.updated_at]));

  const ambulances: VendorAmbulanceView[] = (ambulanceRows ?? []).map((row) => ({
    id: row.id,
    vehicleNumber: row.vehicle_number,
    categoryId: row.category_id,
    categoryName: categoryNames.get(row.category_id) ?? 'Category unavailable',
    model: row.model,
    year: row.year,
    equipment: row.equipment,
    driverName: row.driver_name,
    driverPhone: row.driver_phone,
    driverProfileId: row.driver_profile_id,
    verificationStatus: row.verification_status,
    rejectionReason: row.rejection_reason,
    availability: row.availability,
    isActive: row.is_active,
    stationAddress: row.station_address,
    stationLat: row.station_lat,
    stationLng: row.station_lng,
    hasRc: Boolean(parseVendorAmbulanceDocuments(row.documents).rc),
    lastLocationAt: lastLocation.get(row.id) ?? null
  }));

  const categories: CategoryOption[] = (categoryRows ?? []).map((category) => ({
    id: category.id,
    name: category.name
  }));

  const vendorDocuments = vendorRow ? parseVendorDocuments(vendorRow.documents) : {};
  const storedLocation = vendorDocuments.location;
  const fallbackLocation = defaultVendorLocation(vendorRow?.address || '', vendorRow?.city || '');
  const defaultStation = storedLocation
    ? {
        lat: storedLocation.lat,
        lng: storedLocation.lng,
        address: storedLocation.address || vendorRow?.address || ''
      }
    : {
        lat: fallbackLocation.lat,
        lng: fallbackLocation.lng,
        address: fallbackLocation.address || vendorRow?.address || ''
      };

  return (
    <VendorFleetManager
      ambulances={ambulances}
      categories={categories}
      defaultStation={defaultStation}
    />
  );
}
