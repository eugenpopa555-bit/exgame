import { describe, expect, it } from 'vitest';
import { asReactionStatus, averageReaction, reactionSeconds, reactionVerdict } from '@/lib/reaction-training';

describe('reaction training result', () => {
  it('averages only the caught coins', () => {
    expect(averageReaction([300, 400, 500])).toBe(400);
    expect(averageReaction([])).toBe(0);
  });
  it('says whether the player is good', () => {
    expect(reactionVerdict(10, 380)).toBe('lightning');
    expect(reactionVerdict(9, 450)).toBe('lightning');
    expect(reactionVerdict(9, 451)).toBe('good');
    expect(reactionVerdict(7, 650)).toBe('good');
    expect(reactionVerdict(6, 300)).toBe('slow');
    expect(reactionVerdict(10, 900)).toBe('slow');
    expect(reactionVerdict(0, 0)).toBe('slow');
  });
  it('formats the reaction and reads the status', () => {
    expect(reactionSeconds(420)).toBe('0,42');
    expect(asReactionStatus({ done: false })).toEqual({ done: false });
    expect(asReactionStatus({})).toBeNull();
  });
});

import { bankPileCount, canStake, formatCoins, pileSpot } from '@/lib/coin-bank';
describe('coin bank', () => {
  it('shows no coin in an empty bank and never more than the picture holds', () => {
    expect(bankPileCount(0)).toBe(0);
    expect(bankPileCount(7)).toBe(7);
    expect(bankPileCount(1000)).toBeGreaterThan(12);
    expect(bankPileCount(10_000_000)).toBe(30);
  });
  it('shortens big balances', () => {
    expect(formatCoins(950)).toBe('950');
    expect(formatCoins(1000)).toBe('1K');
    expect(formatCoins(1500)).toBe('1,5K');
    expect(formatCoins(2_300_000)).toBe('2,3M');
  });
  it('lets a player stake only whole coins they own', () => {
    expect(canStake(5, 3)).toBe(true);
    expect(canStake(5, 5)).toBe(true);
    expect(canStake(2, 3)).toBe(false);
    expect(canStake(5, 0)).toBe(false);
    expect(canStake(5, 1.5)).toBe(false);
  });
  it('keeps every resting coin inside the glass', () => {
    for (let i = 0; i < 30; i += 1) { const s = pileSpot(i); expect(s.x).toBeGreaterThan(20); expect(s.x).toBeLessThan(80); expect(s.y).toBeGreaterThan(38); }
  });
});
