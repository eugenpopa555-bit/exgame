import { describe, expect, it } from 'vitest';
import { SCAN_MIN_MS, parseConfirmedAccount, scanAvatarUrl, scanPercent, scanUid } from '@/lib/account-scan';

describe('account scanner', () => {
  it('never shows 100% before the account lookup has answered', () => {
    expect(scanPercent(0, false)).toBe(0);
    expect(scanPercent(SCAN_MIN_MS, false)).toBeLessThan(100);
    expect(scanPercent(SCAN_MIN_MS * 20, false)).toBeLessThan(100);
  });

  it('keeps scanning for the full animation even when the answer is instant', () => {
    expect(scanPercent(SCAN_MIN_MS / 2, true)).toBeLessThan(100);
    expect(scanPercent(SCAN_MIN_MS, true)).toBe(100);
  });

  it('accepts only numeric Free Fire IDs', () => {
    expect(scanUid.safeParse({ uid: '2709490297' }).success).toBe(true);
    expect(scanUid.safeParse({ uid: '12ab' }).success).toBe(false);
  });

  it('forgets a confirmed account after ten minutes', () => {
    const at = Date.parse('2026-11-30T10:00:00.000Z');
    const raw = JSON.stringify({ at, account: { uid: '2709490297', nickname: 'BRANONIM', level: 68 } });
    expect(parseConfirmedAccount(raw, at + 9 * 60_000)?.uid).toBe('2709490297');
    expect(parseConfirmedAccount(raw, at + 10 * 60_000)).toBeNull();
    expect(parseConfirmedAccount('{"at":1,"account":{"uid":"x"}}', 2)).toBeNull();
  });

  it('never returns an uploaded private photo to a signed-out scan', () => {
    expect(scanAvatarUrl('3f0c2f4e-1111-4222-8333-444455556666/9a0c2f4e-1111-4222-8333-444455556666.jpg')).toBeNull();
    expect(scanAvatarUrl(null)).toBeNull();
    expect(scanAvatarUrl('default-avatar:male')).toEqual(expect.any(String));
  });
});
