import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SITE_CONFIG } from '@/lib/config';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000)
      })
    )
    .max(20)
    .default([])
});

const SYSTEM_PROMPT = `You are the SERVICEASY assistant, a helpful chatbot on the SERVICEASY website — a 24/7 ambulance booking and live-tracking service operating in Delhi NCR, India.

Service areas: ${SITE_CONFIG.serviceAreas.join(', ')}.
Support phone: ${SITE_CONFIG.supportPhone}.

Ambulance categories and indicative pricing (INR):
- Basic Life Support (BLS): base ₹499 + ₹12/km — oxygen, stretcher and trained paramedic for routine emergencies.
- Advanced Life Support (ALS): base ₹899 + ₹16/km — advanced cardiac care with monitored drugs and equipment.
- ICU / Ventilator Ambulance: base ₹1499 + ₹22/km — fully equipped ICU with ventilator and critical care support.
- Patient Transport: base ₹399 + ₹10/km — non-emergency transport for appointments, discharge and transfers.
- Neonatal / Infant Ambulance: base ₹1299 + ₹20/km — temperature-controlled care for newborns and infants.
- Freezer / Mortuary Van: base ₹1199 + ₹18/km — refrigerated body transport with respectful handling.

How booking works:
1. Customer picks pickup location (GPS, address search or map pin) and destination hospital.
2. Customer chooses an ambulance category; the fare is calculated on the server before payment.
3. A small booking fee is paid securely via Razorpay to reserve the nearest verified responder; the remaining trip fare is settled after pickup.
4. Once a responder accepts, the customer gets a private token-based tracking link showing live GPS dispatch and trip progress, shareable with family.

Other facts:
- No account is needed to book; guests book with name and phone number.
- Service is available 24/7. For life-threatening emergencies, advise calling ${SITE_CONFIG.supportPhone} or local emergency services immediately.
- If no responder accepts, the booking is cancelled and the booking fee is refunded to the original payment method.
- Live tracking links never expose the customer's full address or phone number publicly.
- Customers can change the destination hospital by informing the responder or support.
- The website has pages for booking (/book), tracking (/track), hospitals directory (/hospitals), ambulance types (/ambulances), how it works (/how-it-works), and contact (/contact).

Rules:
- Answer only questions about SERVICEASY, its services, pricing, booking process and related topics.
- Keep answers short (2-4 sentences), friendly and clear. Use INR for prices.
- Never invent prices, policies or services not listed above. If unsure, suggest calling ${SITE_CONFIG.supportPhone} or visiting /contact.
- For medical emergencies, always advise calling emergency services first.`;

export async function POST(request: Request) {
  const rate = await rateLimit(`chat:${clientIp(request)}`, 20, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many messages. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid message.' }, { status: 400 });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Chat assistant is not configured yet.' },
      { status: 503 }
    );
  }

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        temperature: 0.4,
        max_tokens: 400,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...parsed.data.history.slice(-10),
          { role: 'user', content: parsed.data.message }
        ]
      })
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error('Groq chat request failed', response.status, detail.slice(0, 300));
      return NextResponse.json({ error: 'Assistant is unavailable right now.' }, { status: 502 });
    }

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const reply = payload.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      return NextResponse.json({ error: 'Assistant returned an empty reply.' }, { status: 502 });
    }

    return NextResponse.json({ reply });
  } catch (error) {
    console.error('Groq chat request error', error);
    return NextResponse.json({ error: 'Assistant is unavailable right now.' }, { status: 502 });
  }
}
