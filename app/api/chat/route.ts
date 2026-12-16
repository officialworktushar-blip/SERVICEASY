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

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const GROQ_TIMEOUT_MS = 15000;
const GROQ_RETRY_DELAY_MS = 1000;

const groqChatResponseSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().optional() }).optional() }))
    .optional()
});

const groqErrorSchema = z.object({
  error: z
    .object({
      message: z.string().optional(),
      code: z.union([z.string(), z.number()]).optional()
    })
    .optional()
});

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function groqFailureMessage(status: number): string {
  if (status === 429) return 'The assistant is busy right now. Please try again in a minute.';
  if (status === 401) return 'The assistant is unavailable right now. Please call our support line.';
  if (status === 404) return 'The assistant is temporarily unavailable. Please try again later.';
  return 'The assistant hit a temporary problem. Please try again in a moment.';
}

const SYSTEM_PROMPT = `You are the SERVICEASY assistant, a helpful chatbot on the SERVICEASY website — a 24/7 ambulance booking and live-tracking service operating in ${SITE_CONFIG.defaultCity}, India.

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
3. A small booking fee is paid securely via Razorpay to reserve the nearest verified ambulance vendor; the remaining trip fare is settled after pickup.
4. Once a vendor ambulance accepts, the customer gets a private token-based tracking link showing live GPS dispatch and trip progress, shareable with family.

Other facts:
- No account is needed to book; guests book with name and phone number.
- Service is available 24/7. For life-threatening emergencies, advise calling ${SITE_CONFIG.supportPhone} or local emergency services immediately.
- If no ambulance is found, the booking is cancelled and the booking fee is refunded to the original payment method.
- Live tracking links never expose the customer's full address or phone number publicly.
- Customers can change the destination hospital by informing the driver or support.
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
    console.error('Groq chat request failed', {
      status: 0,
      error: 'GROQ_API_KEY is not defined',
      code: 'missing_api_key',
      model: GROQ_MODEL,
      hasApiKey: false
    });
    return NextResponse.json(
      { error: 'Chat assistant is not configured yet.' },
      { status: 503 }
    );
  }

  const messages = [
    { role: 'system' as const, content: SYSTEM_PROMPT },
    ...parsed.data.history.slice(-10),
    { role: 'user' as const, content: parsed.data.message }
  ];

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          temperature: 0.4,
          max_tokens: 400,
          messages
        }),
        signal: AbortSignal.timeout(GROQ_TIMEOUT_MS)
      });
    } catch (error) {
      console.error('Groq chat request error', {
        error: error instanceof Error ? error.message : String(error),
        model: GROQ_MODEL,
        hasApiKey: Boolean(apiKey),
        attempt
      });
      return NextResponse.json(
        { error: 'Assistant is unavailable right now. Please try again later.' },
        { status: 502 }
      );
    }

    if (response.ok) {
      const parsedPayload = groqChatResponseSchema.safeParse(await response.json());
      const reply = parsedPayload.success
        ? parsedPayload.data.choices?.[0]?.message?.content?.trim()
        : undefined;
      if (!reply) {
        console.error('Groq chat request failed', {
          status: response.status,
          error: 'Empty or malformed completion payload',
          code: 'empty_reply',
          model: GROQ_MODEL,
          hasApiKey: Boolean(apiKey)
        });
        return NextResponse.json({ error: 'Assistant returned an empty reply.' }, { status: 502 });
      }
      return NextResponse.json({ reply });
    }

    const errorBody = groqErrorSchema.safeParse(await response.json().catch(() => null));
    const errorMessage = errorBody.success ? errorBody.data.error?.message ?? '' : '';
    const errorCode = errorBody.success
      ? errorBody.data.error?.code !== undefined
        ? String(errorBody.data.error.code)
        : ''
      : '';
    console.error('Groq chat request failed', {
      status: response.status,
      error: errorMessage || 'Unknown Groq error',
      code: errorCode,
      model: GROQ_MODEL,
      hasApiKey: Boolean(apiKey),
      attempt
    });

    const retryable = response.status === 429 || response.status >= 500;
    if (retryable && attempt === 1) {
      await sleep(GROQ_RETRY_DELAY_MS);
      continue;
    }
    return NextResponse.json({ error: groqFailureMessage(response.status) }, { status: 502 });
  }

  return NextResponse.json(
    { error: 'The assistant hit a temporary problem. Please try again in a moment.' },
    { status: 502 }
  );
}
