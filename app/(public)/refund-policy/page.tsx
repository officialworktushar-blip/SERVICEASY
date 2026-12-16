import type { Metadata } from 'next';
import { LegalDocument, type LegalSection } from '@/components/shared/legal-document';

export const metadata: Metadata = {
  title: 'Refund policy (draft)',
  description: 'Draft rules for refunds of SERVICEASY ambulance booking fees and failed transfers.'
};

const sections: LegalSection[] = [
  {
    heading: 'What can be refunded',
    paragraphs: [
      'The booking fee collected through Razorpay is refundable when no ambulance partner accepts the request, when SERVICEASY cancels the booking, or when the service cannot be provided as booked. The balance of the trip fare is settled directly with the crew and is outside this platform refund process.',
      'A refund is issued to the original payment method. The amount returned is the booking fee actually captured, and Razorpay processing timelines apply before it appears in your account.'
    ]
  },
  {
    heading: 'No ambulance found',
    paragraphs: [
      'If no verified ambulance partner accepts a request, the booking moves to a no-ambulance-found state and a refund is automatically flagged for the paid booking. You will see the updated status on your tracking link.',
      'Where a payment was captured but the booking could not be dispatched, our operations team reconciles the payment and issues the refund through Razorpay with a unique idempotency key so the same refund is never sent twice.'
    ]
  },
  {
    heading: 'Cancellations by the customer',
    paragraphs: [
      'You may cancel from the tracking page while the booking is still in a cancellable state. A refund is considered when cancellation happens before dispatch, or where the crew has not started the trip. Once an ambulance has been dispatched or has reached the pickup point, the booking fee may be retained to cover the reservation.',
      'For urgent changes, call support rather than cancelling silently. Our team can reassign a booking in many cases and avoid the need for a refund.'
    ]
  },
  {
    heading: 'Partial refunds and adjustments',
    paragraphs: [
      'If only part of a captured amount is refundable, a partial refund is issued and the payment is recorded as partially refunded. If the full remaining amount is returned, the payment is recorded as refunded. Multiple refund lines may appear for one payment.',
      'Any bank or card charges applied by your institution are outside our control and are not returned by SERVICEASY.'
    ]
  },
  {
    heading: 'How to request a refund',
    paragraphs: [
      'Use the contact page and quote your tracking token and payment reference. A support agent verifies the booking state before starting a refund. Do not share card numbers, UPI PINs or OTPs with anyone.',
      'This draft still needs exact cancellation cut-off times, statutory refund timelines and dispute-escalation details added by counsel before publication.'
    ]
  }
];

export default function RefundPolicyPage() {
  return (
    <LegalDocument
      title="Refund policy"
      summary="When a SERVICEASY booking fee is returned, how the refund is issued and what to do if you need help."
      sections={sections}
    />
  );
}
