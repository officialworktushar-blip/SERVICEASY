import { randomBytes } from 'crypto';

export function createPublicToken() {
  return randomBytes(24).toString('base64url');
}
