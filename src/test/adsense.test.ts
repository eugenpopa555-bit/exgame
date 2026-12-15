import { describe, expect, it } from 'vitest';
import { validAdSlot, validPublisher, webAdsDue, type AdSettings } from '@/lib/ads';

const settings: AdSettings = {
  enabled: true, interstitialUnit: 'ca-app-pub-9847885218361685/5197731488', rewardedUnit: '', places: ['dame'],
  everyGames: 1, minGapSeconds: 60, dailyCap: 5, entryEnabled: false, entryCoins: 0, entryInterstitial: false,
  webEnabled: true, webPublisherId: 'ca-pub-1234567890123456', webSlotAfterGame: '1234567890',
};
const counters = { day: '2026-12-15', shown: 0, games: 1, lastAt: 0 };
const finish = { counters, place: 'dame', playedMs: 60_000, toPath: '/', now: 10_000, signedIn: true };

describe('website advertising', () => {
  it('accepts only a real AdSense publisher code, never an AdMob one', () => {
    expect(validPublisher('ca-pub-1234567890123456')).toBe(true);
    expect(validPublisher('ca-app-pub-9847885218361685/5197731488')).toBe(false);
    expect(validPublisher('ca-pub-12345')).toBe(false);
    expect(validPublisher('')).toBe(false);
  });

  it('accepts only a numeric AdSense slot', () => {
    expect(validAdSlot('1234567890')).toBe(true);
    expect(validAdSlot('ca-app-pub-1/2')).toBe(false);
    expect(validAdSlot('')).toBe(false);
  });

  it('follows the web switch on its own, not the Android one', () => {
    expect(webAdsDue({ settings, ...finish })).toBe(true);
    expect(webAdsDue({ settings: { ...settings, webEnabled: false }, ...finish })).toBe(false);
    expect(webAdsDue({ settings: { ...settings, enabled: false }, ...finish })).toBe(true);
  });

  it('never shows a site ad where the app shows none', () => {
    expect(webAdsDue({ settings, ...finish, toPath: '/auth' })).toBe(false);
    expect(webAdsDue({ settings, ...finish, place: 'combat-3d' })).toBe(false);
    expect(webAdsDue({ settings, ...finish, playedMs: 1000 })).toBe(false);
    expect(webAdsDue({ settings, ...finish, signedIn: false })).toBe(false);
  });
});
