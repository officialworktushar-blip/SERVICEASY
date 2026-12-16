import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminApi } from '@/lib/admin-api';
import { logAdminAction } from '@/lib/audit';
import { createAdminClient } from '@/lib/supabase/admin';
import { adminBookingAssignSchema, zodMessage } from '@/lib/validation';

const rpcResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional()
});

const reassignableStatuses = new Set(['accepted', 'on_the_way', 'arrived']);

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const payload = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const parsed = adminBookingAssignSchema.safeParse({ ...payload, bookingId: params.id });
  if (!parsed.success) {
    return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select('id, status, category_id, assigned_vendor_id, assigned_ambulance_id')
    .eq('id', parsed.data.bookingId)
    .maybeSingle();

  if (bookingError) {
    console.error('[admin] booking assign load failed', {
      bookingId: parsed.data.bookingId,
      message: bookingError.message,
      code: bookingError.code,
      details: bookingError.details,
      hint: bookingError.hint
    });
    return NextResponse.json({ error: 'Could not load the booking.' }, { status: 502 });
  }
  if (!booking) {
    return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  }

  const isFreshAssign = booking.status === 'searching' && booking.assigned_vendor_id === null;
  const isReassign = reassignableStatuses.has(booking.status);
  if (!isFreshAssign && !isReassign) {
    return NextResponse.json(
      { error: 'This booking cannot be assigned in its current status.' },
      { status: 409 }
    );
  }

  const { data: ambulance, error: ambulanceError } = await supabase
    .from('ambulances')
    .select('id, vendor_id, category_id, is_active, verification_status, availability')
    .eq('id', parsed.data.ambulanceId)
    .maybeSingle();

  if (ambulanceError) {
    console.error('[admin] ambulance assign load failed', {
      bookingId: booking.id,
      ambulanceId: parsed.data.ambulanceId,
      message: ambulanceError.message,
      code: ambulanceError.code,
      details: ambulanceError.details,
      hint: ambulanceError.hint
    });
    return NextResponse.json({ error: 'Could not load the ambulance.' }, { status: 502 });
  }
  if (!ambulance || !ambulance.vendor_id) {
    return NextResponse.json(
      { error: 'Pick an ambulance that belongs to an approved vendor.' },
      { status: 400 }
    );
  }
  if (
    ambulance.category_id !== booking.category_id ||
    !ambulance.is_active ||
    ambulance.verification_status !== 'approved' ||
    ambulance.availability !== 'available'
  ) {
    return NextResponse.json(
      { error: 'That ambulance is not verified, active and available for this category.' },
      { status: 409 }
    );
  }

  const vendorId = ambulance.vendor_id;

  const { data: vendor, error: vendorError } = await supabase
    .from('vendors')
    .select('id, approval_status')
    .eq('id', vendorId)
    .maybeSingle();

  if (vendorError) {
    console.error('[admin] vendor assign load failed', {
      bookingId: booking.id,
      vendorId,
      message: vendorError.message,
      code: vendorError.code,
      details: vendorError.details,
      hint: vendorError.hint
    });
    return NextResponse.json({ error: 'Could not load the vendor.' }, { status: 502 });
  }
  if (!vendor || vendor.approval_status !== 'approved') {
    return NextResponse.json({ error: 'That vendor is not approved.' }, { status: 409 });
  }

  let auditWarning = false;

  if (isFreshAssign) {
    const { data: rpcData, error: rpcError } = await supabase.rpc('accept_booking_by_vendor', {
      p_booking_id: booking.id,
      p_ambulance_id: ambulance.id,
      p_vendor_id: vendorId
    });

    if (rpcError) {
      console.error('[admin] accept_booking_by_vendor failed', {
        bookingId: booking.id,
        ambulanceId: ambulance.id,
        vendorId,
        message: rpcError.message,
        code: rpcError.code,
        details: rpcError.details,
        hint: rpcError.hint
      });
      return NextResponse.json({ error: 'Could not assign the ambulance.' }, { status: 502 });
    }

    const result = rpcResultSchema.safeParse(rpcData);
    if (!result.success) {
      console.error('[admin] accept_booking_by_vendor invalid result', {
        bookingId: booking.id,
        ambulanceId: ambulance.id,
        vendorId,
        data: rpcData
      });
      return NextResponse.json({ error: 'Assignment response was invalid.' }, { status: 502 });
    }
    if (!result.data.ok) {
      return NextResponse.json(
        { error: 'This booking was already assigned or the ambulance is no longer available.' },
        { status: 409 }
      );
    }
  } else {
    // Reassign: the booking already has a vendor/ambulance. Swap them with a
    // checked update, keep the trip status, and free the previous ambulance.
    const previousAmbulanceId = booking.assigned_ambulance_id;

    const { error: requestError } = await supabase
      .from('booking_requests')
      .update({ status: 'accepted', ambulance_id: ambulance.id, responded_at: new Date().toISOString() })
      .eq('booking_id', booking.id)
      .eq('vendor_id', vendorId)
      .eq('status', 'sent');

    if (requestError) {
      console.error('[admin] reassign request update failed', {
        bookingId: booking.id,
        vendorId,
        message: requestError.message,
        code: requestError.code,
        details: requestError.details,
        hint: requestError.hint
      });
    }

    const { error: cancelError } = await supabase
      .from('booking_requests')
      .update({ status: 'cancelled', responded_at: new Date().toISOString() })
      .eq('booking_id', booking.id)
      .eq('status', 'sent');

    if (cancelError) {
      console.error('[admin] reassign request cancel failed', {
        bookingId: booking.id,
        message: cancelError.message,
        code: cancelError.code,
        details: cancelError.details,
        hint: cancelError.hint
      });
    }

    const { error: bookingUpdateError } = await supabase
      .from('bookings')
      .update({
        assigned_vendor_id: vendorId,
        assigned_ambulance_id: ambulance.id,
        updated_at: new Date().toISOString()
      })
      .eq('id', booking.id);

    if (bookingUpdateError) {
      console.error('[admin] reassign booking update failed', {
        bookingId: booking.id,
        vendorId,
        ambulanceId: ambulance.id,
        message: bookingUpdateError.message,
        code: bookingUpdateError.code,
        details: bookingUpdateError.details,
        hint: bookingUpdateError.hint
      });
      return NextResponse.json({ error: 'Could not reassign the booking.' }, { status: 502 });
    }

    const { error: busyError } = await supabase
      .from('ambulances')
      .update({ availability: 'busy', updated_at: new Date().toISOString() })
      .eq('id', ambulance.id);

    if (busyError) {
      console.error('[admin] reassign ambulance busy update failed', {
        bookingId: booking.id,
        ambulanceId: ambulance.id,
        message: busyError.message,
        code: busyError.code,
        details: busyError.details,
        hint: busyError.hint
      });
    }

    if (previousAmbulanceId && previousAmbulanceId !== ambulance.id) {
      const { error: freeError } = await supabase
        .from('ambulances')
        .update({ availability: 'available', updated_at: new Date().toISOString() })
        .eq('id', previousAmbulanceId);

      if (freeError) {
        console.error('[admin] reassign previous ambulance release failed', {
          bookingId: booking.id,
          ambulanceId: previousAmbulanceId,
          message: freeError.message,
          code: freeError.code,
          details: freeError.details,
          hint: freeError.hint
        });
      }
    }
  }

  try {
    await logAdminAction({
      adminId: auth.context.user.id,
      action: isFreshAssign ? 'assign_booking' : 'reassign_booking',
      entityType: 'booking',
      entityId: booking.id,
      changes: {
        ambulanceId: ambulance.id,
        vendorId,
        mode: parsed.data.mode,
        previousVendorId: booking.assigned_vendor_id,
        previousAmbulanceId: booking.assigned_ambulance_id
      }
    });
  } catch {
    auditWarning = true;
    console.error('[admin] assign audit failed', { bookingId: booking.id });
  }

  return NextResponse.json({ ok: true, auditWarning });
}
