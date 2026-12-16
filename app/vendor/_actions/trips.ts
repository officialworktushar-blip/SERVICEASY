'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { VendorActionResult } from '@/lib/action-result';
import { getCurrentUser, requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { toJson } from '@/lib/utils';
import { logAdminActionSafe } from '@/lib/audit';

export type TripActionResult = VendorActionResult & {
  bookingId?: string;
  status?: string;
};

const acceptSchema = z.object({
  requestId: z.string().uuid(),
  ambulanceId: z.string().uuid()
});

const requestSchema = z.object({
  requestId: z.string().uuid()
});

const changeAmbulanceSchema = z.object({
  bookingId: z.string().uuid(),
  ambulanceId: z.string().uuid()
});

const tripStatusSchema = z.object({
  bookingId: z.string().uuid(),
  status: z.enum(['on_the_way', 'arrived', 'picked_up', 'completed', 'cancelled'])
});

const driverAvailabilitySchema = z.object({
  ambulanceId: z.string().uuid(),
  availability: z.enum(['available', 'offline'])
});

const rpcJsonSchema = z
  .object({
    ok: z.boolean(),
    reason: z.string().optional(),
    status: z.string().optional()
  })
  .passthrough();

function acceptReasonMessage(reason: string | undefined): string {
  switch (reason) {
    case 'already_taken':
      return 'Another vendor already accepted this booking.';
    case 'ambulance_unavailable':
      return 'Ambulance not available.';
    case 'category_mismatch':
      return 'This ambulance does not match the category.';
    case 'not_your_ambulance':
      return 'This ambulance does not belong to your fleet.';
    case 'vendor_not_approved':
      return 'Your vendor account is not approved yet.';
    case 'booking_not_found':
      return 'This booking is no longer available.';
    default:
      return 'Could not accept this booking.';
  }
}

function tripReasonMessage(reason: string | undefined): string {
  switch (reason) {
    case 'invalid_transition':
      return 'That status change is not available right now.';
    case 'not_assigned':
      return 'This trip is not assigned to your fleet.';
    case 'forbidden':
    case 'unauthorized':
      return 'You are not allowed to update this trip.';
    case 'not_found':
      return 'Trip not found.';
    default:
      return 'Could not update the trip.';
  }
}

function logTripFailure(step: string, userId: string, context: Record<string, unknown>, error: unknown) {
  console.error('[vendor/trips] failure', {
    step,
    userId,
    ...context,
    message: errorFieldValue(error, 'message') ?? String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint')
  });
}

export async function acceptBookingAction(input: unknown): Promise<TripActionResult> {
  const context = await requireVendor();
  const parsed = acceptSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Invalid request.' };
  }

  const admin = createAdminClient();
  const { requestId, ambulanceId } = parsed.data;

  const { data: requestRow, error: requestError } = await admin
    .from('booking_requests')
    .select('id, booking_id, vendor_id, status, expires_at')
    .eq('id', requestId)
    .maybeSingle();

  if (requestError) {
    logTripFailure('booking_requests.select', context.user.id, { requestId }, requestError);
    return { ok: false, message: 'Could not load this request.' };
  }

  if (
    !requestRow ||
    requestRow.vendor_id !== context.vendor.id ||
    requestRow.status !== 'sent' ||
    (requestRow.expires_at !== null && Date.parse(requestRow.expires_at) <= Date.now())
  ) {
    return {
      ok: false,
      message: 'This request is no longer available. Another vendor may have accepted.'
    };
  }

  const { data: rpcData, error: rpcError } = await admin.rpc('accept_booking_by_vendor', {
    p_booking_id: requestRow.booking_id,
    p_ambulance_id: ambulanceId,
    p_vendor_id: context.vendor.id
  });

  if (rpcError) {
    logTripFailure('accept_booking_by_vendor', context.user.id, { requestId }, rpcError);
    return { ok: false, message: 'Could not accept this booking.' };
  }

  const result = rpcJsonSchema.safeParse(rpcData);
  if (!result.success) {
    logTripFailure('accept_booking_by_vendor.parse', context.user.id, { requestId }, rpcData);
    return { ok: false, message: 'Accept response was invalid.' };
  }

  if (!result.data.ok) {
    return { ok: false, message: acceptReasonMessage(result.data.reason) };
  }

  await logAdminActionSafe({
    adminId: context.user.id,
    action: 'vendor_accept_booking',
    entityType: 'booking',
    entityId: requestRow.booking_id,
    changes: toJson({
      requestId,
      ambulanceId,
      vendorId: context.vendor.id
    })
  });

  revalidatePath('/vendor');
  revalidatePath('/vendor/bookings');
  revalidatePath(`/vendor/trips/${requestRow.booking_id}`);

  return {
    ok: true,
    message: 'Booking accepted.',
    bookingId: requestRow.booking_id
  };
}

export async function rejectRequestAction(input: unknown): Promise<VendorActionResult> {
  const context = await requireVendor();
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Invalid request.' };
  }

  const admin = createAdminClient();
  const { requestId } = parsed.data;

  const { data: requestRow, error: requestError } = await admin
    .from('booking_requests')
    .select('id, booking_id, vendor_id, status')
    .eq('id', requestId)
    .maybeSingle();

  if (requestError) {
    logTripFailure('booking_requests.select', context.user.id, { requestId }, requestError);
    return { ok: false, message: 'Could not load this request.' };
  }

  if (!requestRow || requestRow.vendor_id !== context.vendor.id) {
    return { ok: false, message: 'This request is not yours.' };
  }

  if (requestRow.status !== 'sent') {
    return { ok: false, message: 'This request is no longer available.' };
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from('booking_requests')
    .update({ status: 'rejected', responded_at: nowIso })
    .eq('id', requestId)
    .eq('status', 'sent')
    .select('id');

  if (updateError) {
    logTripFailure('booking_requests.update', context.user.id, { requestId }, updateError);
    return { ok: false, message: 'Could not reject this request.' };
  }

  if (!updated?.length) {
    return { ok: false, message: 'This request is no longer available.' };
  }

  revalidatePath('/vendor');
  revalidatePath('/vendor/bookings');

  return { ok: true, message: 'Request rejected.' };
}

export async function changeAssignedAmbulanceAction(input: unknown): Promise<TripActionResult> {
  const context = await requireVendor();
  const parsed = changeAmbulanceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Invalid request.' };
  }

  const admin = createAdminClient();
  const { bookingId, ambulanceId } = parsed.data;

  const { data: booking, error: bookingError } = await admin
    .from('bookings')
    .select('id, status, category_id, assigned_vendor_id, assigned_ambulance_id')
    .eq('id', bookingId)
    .maybeSingle();

  if (bookingError) {
    logTripFailure('bookings.select', context.user.id, { bookingId }, bookingError);
    return { ok: false, message: 'Could not load this trip.' };
  }

  if (
    !booking ||
    booking.assigned_vendor_id !== context.vendor.id ||
    booking.status !== 'accepted'
  ) {
    return { ok: false, message: 'The ambulance can only be changed before the trip starts.' };
  }

  const previousAmbulanceId = booking.assigned_ambulance_id;
  if (!previousAmbulanceId) {
    return { ok: false, message: 'This trip has no ambulance assigned.' };
  }
  if (previousAmbulanceId === ambulanceId) {
    return { ok: false, message: 'That ambulance is already assigned.' };
  }

  const { data: ambulance, error: ambulanceError } = await admin
    .from('ambulances')
    .select('id, vendor_id, category_id, is_active, verification_status, availability')
    .eq('id', ambulanceId)
    .maybeSingle();

  if (ambulanceError) {
    logTripFailure('ambulances.select', context.user.id, { bookingId, ambulanceId }, ambulanceError);
    return { ok: false, message: 'Could not load the ambulance.' };
  }

  if (
    !ambulance ||
    ambulance.vendor_id !== context.vendor.id ||
    ambulance.category_id !== booking.category_id ||
    !ambulance.is_active ||
    ambulance.verification_status !== 'approved' ||
    ambulance.availability !== 'available'
  ) {
    return { ok: false, message: 'That ambulance is not available for this trip.' };
  }

  const nowIso = new Date().toISOString();
  const { data: updatedBookings, error: updateError } = await admin
    .from('bookings')
    .update({ assigned_ambulance_id: ambulanceId, updated_at: nowIso })
    .eq('id', bookingId)
    .eq('status', 'accepted')
    .eq('assigned_vendor_id', context.vendor.id)
    .eq('assigned_ambulance_id', previousAmbulanceId)
    .select('id');

  if (updateError) {
    logTripFailure('bookings.update', context.user.id, { bookingId, ambulanceId }, updateError);
    return { ok: false, message: 'Could not change the ambulance.' };
  }

  if (!updatedBookings?.length) {
    return { ok: false, message: 'The trip changed while you were updating. Refresh and try again.' };
  }

  const { error: freeError } = await admin
    .from('ambulances')
    .update({ availability: 'available', updated_at: nowIso })
    .eq('id', previousAmbulanceId)
    .eq('availability', 'busy');
  if (freeError) {
    logTripFailure('ambulances.free', context.user.id, { bookingId, previousAmbulanceId }, freeError);
  }

  const { error: busyError } = await admin
    .from('ambulances')
    .update({ availability: 'busy', updated_at: nowIso })
    .eq('id', ambulanceId);
  if (busyError) {
    logTripFailure('ambulances.busy', context.user.id, { bookingId, ambulanceId }, busyError);
    return { ok: false, message: 'Ambulance was reassigned but could not be marked busy.' };
  }

  const { error: requestError } = await admin
    .from('booking_requests')
    .update({ ambulance_id: ambulanceId })
    .eq('booking_id', bookingId)
    .eq('vendor_id', context.vendor.id)
    .eq('status', 'accepted');
  if (requestError) {
    logTripFailure('booking_requests.update', context.user.id, { bookingId, ambulanceId }, requestError);
  }

  await logAdminActionSafe({
    adminId: context.user.id,
    action: 'vendor_change_ambulance',
    entityType: 'booking',
    entityId: bookingId,
    changes: toJson({ from: previousAmbulanceId, to: ambulanceId })
  });

  revalidatePath('/vendor/bookings');
  revalidatePath(`/vendor/trips/${bookingId}`);

  return { ok: true, message: 'Ambulance updated.', bookingId };
}

export async function updateVendorTripStatusAction(input: unknown): Promise<TripActionResult> {
  const context = await requireVendor();
  const parsed = tripStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Invalid status.' };
  }

  const admin = createAdminClient();
  const { bookingId, status } = parsed.data;

  const { data: booking, error: bookingError } = await admin
    .from('bookings')
    .select('id, assigned_vendor_id')
    .eq('id', bookingId)
    .maybeSingle();

  if (bookingError) {
    logTripFailure('bookings.select', context.user.id, { bookingId }, bookingError);
    return { ok: false, message: 'Could not load this trip.' };
  }

  if (!booking || booking.assigned_vendor_id !== context.vendor.id) {
    return { ok: false, message: 'This trip is not assigned to your fleet.' };
  }

  const { data: rpcData, error: rpcError } = await admin.rpc('update_trip_status_vendor', {
    p_booking_id: bookingId,
    p_new_status: status,
    p_actor_profile_id: context.user.id
  });

  if (rpcError) {
    logTripFailure('update_trip_status_vendor', context.user.id, { bookingId, status }, rpcError);
    return { ok: false, message: 'Could not update the trip.' };
  }

  const result = rpcJsonSchema.safeParse(rpcData);
  if (!result.success) {
    logTripFailure('update_trip_status_vendor.parse', context.user.id, { bookingId }, rpcData);
    return { ok: false, message: 'Status response was invalid.' };
  }

  if (!result.data.ok) {
    return { ok: false, message: tripReasonMessage(result.data.reason) };
  }

  revalidatePath('/vendor');
  revalidatePath('/vendor/bookings');
  revalidatePath(`/vendor/trips/${bookingId}`);

  return { ok: true, message: 'Trip updated.', bookingId, status: result.data.status };
}

// ---------------------------------------------------------------------------
// Driver helpers (vendor-created driver logins, profiles.role = 'responder')
// ---------------------------------------------------------------------------

async function requireDriverAmbulance(ambulanceId: string) {
  const context = await getCurrentUser();
  if (!context || context.profile.role !== 'responder') return null;

  const admin = createAdminClient();
  const { data: ambulance, error } = await admin
    .from('ambulances')
    .select('id, vendor_id, driver_profile_id, is_active, verification_status, availability')
    .eq('id', ambulanceId)
    .maybeSingle();

  if (error) {
    logTripFailure('driver.ambulances.select', context.user.id, { ambulanceId }, error);
    return null;
  }

  if (!ambulance || ambulance.driver_profile_id !== context.user.id) return null;
  return { context, ambulance };
}

export async function setDriverAvailabilityAction(input: unknown): Promise<VendorActionResult> {
  const parsed = driverAvailabilitySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Invalid request.' };
  }

  const driver = await requireDriverAmbulance(parsed.data.ambulanceId);
  if (!driver) {
    return { ok: false, message: 'This ambulance is not assigned to you.' };
  }

  if (
    parsed.data.availability === 'available' &&
    (!driver.ambulance.is_active || driver.ambulance.verification_status !== 'approved')
  ) {
    return { ok: false, message: 'This ambulance is not approved for dispatch yet.' };
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const { error } = await admin
    .from('ambulances')
    .update({ availability: parsed.data.availability, updated_at: nowIso })
    .eq('id', parsed.data.ambulanceId);

  if (error) {
    logTripFailure('driver.availability', driver.context.user.id, parsed.data, error);
    return { ok: false, message: 'Could not update availability.' };
  }

  revalidatePath('/responder');
  return { ok: true, message: 'Availability updated.' };
}
