import { describe, expect, it } from 'vitest';
import { adBlockedPath, adPlace, countGame, countShown, freshCounters, interstitialDue, validAdUnit, type AdSettings } from '@/lib/ads';

const settings: AdSettings = { enabled: true, interstitialUnit: 'ca-app-pub-9847885218361685/5197731488', rewardedUnit: '', places: ['dame', 'ex-runner'], everyGames: 2, minGapSeconds: 180, dailyCap: 3, entryEnabled: true, entryCoins: 100, webEnabled: false, webPublisherId: '', webSlotAfterGame: '' };
const now = 1_000_000_000;
const due = (over: Partial<Parameters<typeof interstitialDue>[0]> = {}) => interstitialDue({ settings, counters: { day: 'd', shown: 0, games: 2, lastAt: 0 }, place: 'dame', playedMs: 60_000, toPath: '/gaming', now, signedIn: true, ...over });

describe('full-screen ads after games', () => {
  it('follow a finished game in a chosen place', () => { expect(due()).toBe(true); });
  it('never appear when the owner switched ads off', () => { expect(due({ settings: { ...settings, enabled: false } })).toBe(false); });
  it('appear only after the games the owner chose', () => { expect(due({ place: 'ex-puzzle' })).toBe(false); });
  it('wait for the chosen number of games', () => { expect(due({ counters: { day: 'd', shown: 0, games: 1, lastAt: 0 } })).toBe(false); });
  it('keep the chosen pause between two ads', () => {
    expect(due({ counters: { day: 'd', shown: 1, games: 2, lastAt: now - 179_000 } })).toBe(false);
    expect(due({ counters: { day: 'd', shown: 1, games: 2, lastAt: now - 180_000 } })).toBe(true);
  });
  it('stop at the daily maximum', () => { expect(due({ counters: { day: 'd', shown: 3, games: 5, lastAt: 0 } })).toBe(false); });
  it('never cover a game, sign-in or payment screen', () => {
    for (const toPath of ['/gaming/dame', '/auth', '/reset-password', '/shop']) expect(due({ toPath })).toBe(false);
    expect(adBlockedPath('/')).toBe(false);
  });
  it('skip a visit too short to be a game and signed-out visitors', () => {
    expect(due({ playedMs: 5_000 })).toBe(false);
    expect(due({ signedIn: false })).toBe(false);
  });
  it('count games per day and start again after an ad', () => {
    const two = countGame(countGame(null, 'a'), 'a');
    expect(two.games).toBe(2);
    expect(countShown(two, now)).toEqual({ day: 'a', shown: 1, games: 0, lastAt: now });
    expect(countGame({ ...freshCounters('a'), shown: 3, games: 4 }, 'b')).toEqual({ day: 'b', shown: 0, games: 1, lastAt: 0 });
  });
  it('recognise the game from its address and real ad codes', () => {
    expect(adPlace('/gaming/race-room/abc')).toBe('race-room');
    expect(adPlace('/gaming')).toBeNull();
    expect(validAdUnit('ca-app-pub-9847885218361685/5197731488')).toBe(true);
    expect(validAdUnit('ca-app-pub-9847885218361685~5017447287')).toBe(false);
  });
});
