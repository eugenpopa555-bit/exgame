import { z } from 'zod';

export const TELEGRAM_RESET_SECONDS = 60;
export const recoveryIdentity = z.object({ uid: z.string().regex(/^\d{5,20}$/) });
export const recoveryRequest = z.object({ requestId: z.uuid(), secret: z.string().regex(/^[a-f0-9]{48}$/) });
export function recoverySeconds(expiresAt: string, now = Date.now()) {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
}