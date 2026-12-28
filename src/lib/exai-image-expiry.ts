/** Generated EX AI pictures are temporary for 24 hours unless their owner saves them. */
export const IMAGE_TTL_MS = 24 * 60 * 60 * 1000;
export type ImageState = { path: string; expiresAt: string | null; expired: boolean };

/** Minutes left until removal, never negative. */
export function minutesLeft(expiresAt: string, now: number): number {
  const at = Date.parse(expiresAt);
  return Number.isFinite(at) ? Math.max(0, Math.ceil((at - now) / 60_000)) : 0;
}
export function leftLabel(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}
