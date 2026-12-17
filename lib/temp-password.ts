import { randomBytes } from 'node:crypto';

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*()-_=+';

function pick(pool: string, bytes: Buffer, offset: number): string {
  return pool[bytes[offset] % pool.length];
}

// Generates a temporary password with at least one character from each class.
// Server-side only; never log or persist the result.
export function generateTemporaryPassword(length = 16): string {
  const size = Math.max(12, length);
  const required = [
    pick(LOWER, randomBytes(1), 0),
    pick(UPPER, randomBytes(1), 0),
    pick(DIGITS, randomBytes(1), 0),
    pick(SYMBOLS, randomBytes(1), 0)
  ];
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const bytes = randomBytes(size);
  const chars: string[] = [];
  for (let index = 0; index < size; index += 1) {
    chars.push(all[bytes[index] % all.length]);
  }
  for (let index = 0; index < required.length; index += 1) {
    chars[index] = required[index];
  }
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const swap = bytes[index] % (index + 1);
    const tmp = chars[index];
    chars[index] = chars[swap];
    chars[swap] = tmp;
  }
  return chars.join('');
}
