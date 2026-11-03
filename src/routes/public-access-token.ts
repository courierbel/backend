import { randomBytes } from 'node:crypto';

/** URL-safe токен для публичной ссылки на DELIVERY-waypoint (~43 символа). */
export function generatePublicAccessToken(): string {
  return randomBytes(32).toString('base64url');
}
