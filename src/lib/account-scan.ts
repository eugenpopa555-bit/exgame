import { z } from 'zod';
import { defaultAvatarUrl } from './default-avatars';

export const scanUid = z.object({ uid: z.string().regex(/^\d{5,15}$/) });

export type ScanPlayer = { nickname: string; level: number | null; clanName: string | null; avatarUrl: string | null };
export type ScanAccount = ScanPlayer & { uid: string; bannerUrl: string | null };
export type ScanResult = { account: ScanAccount | null; players: ScanPlayer[] };

/** Photo shown by the signed-out scan: only an app-owned catalog portrait, never a player's uploaded photo. */
export function scanAvatarUrl(stored: string | null | undefined): string | null {
  return defaultAvatarUrl(stored);
}

/** The scan always plays this long, so a fast answer still shows the scanner. */
export const SCAN_MIN_MS = 2600;

/** Shown percentage: reaches 100 only once the account lookup has really answered. */
export function scanPercent(elapsedMs: number, answered: boolean): number {
  const timed = Math.max(0, Math.min(1, elapsedMs / SCAN_MIN_MS));
  if (answered && timed >= 1) return 100;
  return Math.min(99, Math.floor(timed * 92 + (elapsedMs > SCAN_MIN_MS ? Math.min(7, (elapsedMs - SCAN_MIN_MS) / 1000) : 0)));
}

const STORE = 'exg-recovery-account';
const INTENT = 'exg-recovery-code';
const LIFE_MS = 10 * 60_000;

/** A confirmed account is remembered only briefly, and only on this device's open tab. */
export function parseConfirmedAccount(raw: string | null, now = Date.now()): ScanAccount | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { at?: unknown; account?: Partial<ScanAccount> };
    const account = saved.account;
    if (typeof saved.at !== 'number' || now - saved.at >= LIFE_MS || now < saved.at) return null;
    if (!account || !scanUid.safeParse({ uid: account.uid }).success || typeof account.nickname !== 'string') return null;
    return {
      uid: account.uid as string, nickname: account.nickname,
      level: typeof account.level === 'number' ? account.level : null,
      clanName: typeof account.clanName === 'string' ? account.clanName : null,
      avatarUrl: typeof account.avatarUrl === 'string' ? account.avatarUrl : null,
      bannerUrl: typeof account.bannerUrl === 'string' ? account.bannerUrl : null,
    };
  } catch { return null; }
}

export function saveConfirmedAccount(account: ScanAccount | null) {
  try {
    if (account) sessionStorage.setItem(STORE, JSON.stringify({ at: Date.now(), account }));
    else sessionStorage.removeItem(STORE);
  } catch { /* the next screen simply asks for the ID again */ }
}

export function readConfirmedAccount(): ScanAccount | null {
  try { return parseConfirmedAccount(sessionStorage.getItem(STORE)); } catch { return null; }
}

/** Support → "ask for a code" opens the recovery form once. */
export function askRecoveryCode() { try { sessionStorage.setItem(INTENT, '1'); } catch { /* ignore */ } }
export function takeRecoveryCodeIntent(): boolean {
  try { const wanted = sessionStorage.getItem(INTENT) === '1'; sessionStorage.removeItem(INTENT); return wanted; } catch { return false; }
}
