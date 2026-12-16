import type { Metadata } from 'next';
import { LegalDocument, type LegalSection } from '@/components/shared/legal-document';

export const metadata: Metadata = {
  title: 'Terms of service (draft)',
  description: 'Draft terms governing the use of SERVICEASY ambulance booking and tracking services.'
};

const sections: LegalSection[] = [
  {
    heading: 'Using the service',
    paragraphs: [
      'SERVICEASY provides a technology platform to request patient transport, calculate a fare, take a booking fee and connect a booking with an available verified ambulance partner. We are a facilitator and do not directly employ every vendor or crew on the platform.',
      'You confirm that the information you submit is accurate, that you are authorised to book for the patient, and that you will use the service lawfully. The tracking token is a credential; do not publish or share it with people who do not need the booking status.'
    ]
  },
  {
    heading: 'Fares and payment',
    paragraphs: [
      'A quote is generated from the pickup pin, the chosen destination and the selected category. The booking fee shown at checkout is collected through Razorpay to reserve dispatch. The balance of the estimated trip fare is settled directly after pickup based on the final route and any agreed wait time.',
      'Tolls, parking and out-of-station charges may be additional and should be confirmed with the crew. Prices shown for enquiry-only categories are indicative until our operations team confirms availability and a final quote.'
    ]
  },
  {
    heading: 'Cancellations and availability',
    paragraphs: [
      'A booking may be cancelled from the tracking page while it is still in a cancellable state. Refund eligibility depends on the stage of dispatch and the refund policy published on this site.',
      'If no ambulance partner accepts the request, the booking is closed and the booking fee is refunded to the original payment method. Delays caused by traffic, weather, road closures or wrong pickup information are outside our reasonable control.'
    ]
  },
  {
    heading: 'Responsibilities',
    paragraphs: [
      "Provide an accurate pickup pin, a reachable phone number and the patient's basic condition so the right crew and vehicle are sent. Keep the patient and luggage ready when the crew arrives.",
      'Vendors and their crews are responsible for the safe operation of their vehicles and for care within their qualification. Customers must not ask a crew to break traffic laws or exceed the agreed scope of service.'
    ]
  },
  {
    heading: 'Liability and disputes',
    paragraphs: [
      'Our liability is limited to the amount paid for the booking fee where permitted by law. We do not replace emergency medical services; call the national emergency number for immediate medical emergencies.',
      'Disputes should first be raised with support using the contact page. This draft still needs governing-law, jurisdiction and limitation wording added by counsel before publication.'
    ]
  }
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of service"
      summary="The ground rules for booking an ambulance, using a tracking link and settling the fare."
      sections={sections}
    />
  );
}
