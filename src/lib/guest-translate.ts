/** The translator page that opens from its own link, without an account. Shared by the page, Admin and the server. */
export const GUEST_KEY_PATTERN = /^[A-Za-z0-9]{20,40}$/;
export const GUEST_DAILY_DEFAULT = 20;
export const GUEST_DAILY_MAX = 200;
/** One phone or network may start this many translations a day through the link. */
export const GUEST_PER_VISITOR_DAILY = 8;

export type GuestLinkRow = { key: string | null; enabled: boolean; owner_id: string | null };

/** The link opens only while it is switched on, has an owner and the address carries its exact key. */
export function guestLinkOpen(row: GuestLinkRow | null | undefined, given: unknown): row is GuestLinkRow & { key: string; owner_id: string } {
  if (!row || !row.enabled || !row.key || !row.owner_id) return false;
  if (typeof given !== 'string' || !GUEST_KEY_PATTERN.test(given) || given.length !== row.key.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ row.key.charCodeAt(i);
  return diff === 0;
}

/** A ticket issued through the link can only ever translate; it never opens the EX AI conversation. */
export function liveMode(requested: string | null, guest: boolean): 'voice' | 'translate' {
  return guest || requested === 'translate' ? 'translate' : 'voice';
}

export function guestDailyLimit(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(GUEST_DAILY_MAX, Math.max(1, n)) : GUEST_DAILY_DEFAULT;
}

export function guestLinkPath(key: string) { return `/traducator/${key}`; }
