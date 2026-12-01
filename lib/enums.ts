export const requestStatusValues = ['sent', 'accepted', 'rejected', 'expired', 'cancelled'] as const;
export const approvalStatusValues = ['pending', 'approved', 'rejected', 'suspended'] as const;
export const bookingStatusValues = [
  'pending_payment',
  'searching',
  'accepted',
  'on_the_way',
  'arrived',
  'picked_up',
  'completed',
  'cancelled',
  'no_ambulance_found'
] as const;
export const responderStatusValues = ['offline', 'available', 'busy'] as const;
export const paymentStatusValues = ['created', 'paid', 'failed', 'refunded', 'partially_refunded'] as const;
export const userRoleValues = ['customer', 'responder', 'admin'] as const;

export type RequestStatus = (typeof requestStatusValues)[number];
export type ApprovalStatus = (typeof approvalStatusValues)[number];
export type BookingStatus = (typeof bookingStatusValues)[number];
export type ResponderStatus = (typeof responderStatusValues)[number];
export type PaymentStatus = (typeof paymentStatusValues)[number];
export type UserRole = (typeof userRoleValues)[number];
