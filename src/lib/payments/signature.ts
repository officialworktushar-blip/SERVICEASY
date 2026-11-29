import { createHmac, timingSafeEqual } from 'crypto';

export function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function verifyHmacSha256(payload: string, signature: string, secret: string) {
  const expected = createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return safeEqual(expected, signature.trim());
}
