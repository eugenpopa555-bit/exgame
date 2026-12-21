import { describe, expect, it } from 'vitest';
import { guestDailyLimit, guestLinkOpen, liveMode } from '@/lib/guest-translate';

const key = 'AbCdEfGhJkLmNpQrStUvWx23';
const row = { key, enabled: true, owner_id: 'owner' };

describe('translator link without an account', () => {
  it('opens only with the exact key while the owner has it switched on', () => {
    expect(guestLinkOpen(row, key)).toBe(true);
    expect(guestLinkOpen(row, `${key.slice(0, -1)}4`)).toBe(false);
    expect(guestLinkOpen({ ...row, enabled: false }, key)).toBe(false);
    expect(guestLinkOpen({ ...row, key: null }, key)).toBe(false);
    expect(guestLinkOpen({ ...row, owner_id: null }, key)).toBe(false);
    expect(guestLinkOpen(null, key)).toBe(false);
    expect(guestLinkOpen(row, '')).toBe(false);
    expect(guestLinkOpen(row, undefined)).toBe(false);
  });

  it('never lets a link ticket open the EX AI conversation', () => {
    expect(liveMode(null, true)).toBe('translate');
    expect(liveMode('voice', true)).toBe('translate');
    expect(liveMode('translate', false)).toBe('translate');
    expect(liveMode(null, false)).toBe('voice');
  });

  it('keeps the daily number of starts within the allowed range', () => {
    expect(guestDailyLimit(0)).toBe(1);
    expect(guestDailyLimit(5000)).toBe(200);
    expect(guestDailyLimit('35')).toBe(35);
    expect(guestDailyLimit('abc')).toBe(20);
  });
});
