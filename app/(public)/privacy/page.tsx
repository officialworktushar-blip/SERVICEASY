import type { Metadata } from 'next';
import { LegalDocument, type LegalSection } from '@/components/shared/legal-document';

export const metadata: Metadata = {
  title: 'Privacy policy (draft)',
  description: 'Draft privacy policy for SERVICEASY ambulance booking and tracking, pending legal review.'
};

const sections: LegalSection[] = [
  {
    heading: 'Information we collect',
    paragraphs: [
      'When you create a booking we collect the name and phone number you provide, the pickup and destination coordinates and addresses, the ambulance category you choose, and the booking status. A private tracking token is generated for that booking.',
      'If you register as a vendor, driver or administrator, we also collect the details required to review your application, such as business information, vehicle details, licence details and identity documents. Payment transactions are handled by Razorpay; we store the order, payment and refund identifiers and the amount, not full card numbers.'
    ]
  },
  {
    heading: 'Why we use it',
    paragraphs: [
      'We use booking details to dispatch an ambulance, share the pickup point with the assigned vendor and crew, calculate the fare, send confirmations by email or phone, and keep an audit trail of administrative actions.',
      'Live location is used only while a trip is active. It is broadcast on a token-scoped channel so that family members with the tracking link can see progress without receiving your full contact details.'
    ]
  },
  {
    heading: 'Sharing',
    paragraphs: [
      'Booking details are shared with the assigned vendor, its crew and, where needed, the destination hospital. We do not sell personal information. Service providers such as Supabase, Razorpay and map/geocoding providers process data only to deliver their part of the service.',
      'Anyone who holds a booking tracking token can view that booking status and live location. Treat the link as sensitive and share it only with people you trust.'
    ]
  },
  {
    heading: 'Retention and security',
    paragraphs: [
      'Operational records are retained for as long as needed to complete the trip, resolve payment disputes and meet legal or accounting obligations. Access to administrative tools is restricted and audited.',
      'We use server-side validation, row-level security, signed URLs for documents, and HMAC verification for payment webhooks. No system can guarantee absolute security, so please report suspected misuse immediately through the contact page.'
    ]
  },
  {
    heading: 'Your choices',
    paragraphs: [
      'You can request access to, correction of, or deletion of your personal information by contacting support. We may retain records that must be kept for payment, safety or legal reasons.',
      'This draft does not yet describe formal grievance officer details, data-retention periods, or cross-border transfer disclosures. These must be added before publication.'
    ]
  }
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy policy"
      summary="How SERVICEASY handles the information needed to dispatch an ambulance, process a payment and keep a family informed."
      sections={sections}
    />
  );
}
