import { expect, it } from 'vitest';
import { averageDiamonds, entryStage, pickEntryOutcome, reelStrip, validChances } from '@/lib/entry-spin';

const chances = { one: 20, five: 5, ten: 1, box: 10 };

it('a roll pays 10, then 5, then 1 diamond, then the box, and the rest wins nothing', () => {
  expect(pickEntryOutcome(0.5, chances)).toBe('d10');
  expect(pickEntryOutcome(1, chances)).toBe('d5');
  expect(pickEntryOutcome(5.99, chances)).toBe('d5');
  expect(pickEntryOutcome(6, chances)).toBe('d1');
  expect(pickEntryOutcome(26, chances)).toBe('box');
  expect(pickEntryOutcome(36, chances)).toBe('none');
  expect(pickEntryOutcome(99.9, chances)).toBe('none');
});

it('with every chance at zero nobody wins anything', () => {
  for (const roll of [0, 10, 50, 99.99]) expect(pickEntryOutcome(roll, { one: 0, five: 0, ten: 0, box: 0 })).toBe('none');
});

it('chances can never add up to more than 100% or be negative', () => {
  expect(validChances(chances)).toBe(true);
  expect(validChances({ one: 60, five: 30, ten: 10, box: 0.5 })).toBe(false);
  expect(validChances({ one: -1, five: 0, ten: 0, box: 0 })).toBe(false);
  expect(validChances({ one: Number.NaN, five: 0, ten: 0, box: 0 })).toBe(false);
});

it('the owner sees the average diamonds given per spin', () => {
  expect(averageDiamonds(chances)).toBeCloseTo(0.55);
});

it('entry shows the free spin once a day, then the paid offer only when the wallet covers it', () => {
  const base = { enabled: true, cost: 100, freeDone: false, paidDone: false, balance: 0 };
  expect(entryStage(base)).toBe('free');
  expect(entryStage({ ...base, freeDone: true, balance: 99 })).toBeNull();
  expect(entryStage({ ...base, freeDone: true, balance: 100 })).toBe('offer');
  expect(entryStage({ ...base, freeDone: true, paidDone: true, balance: 500 })).toBeNull();
  expect(entryStage({ ...base, enabled: false })).toBeNull();
  expect(entryStage(null)).toBeNull();
});

it('the reel stops on the outcome the server decided', () => {
  expect(reelStrip('box', 44, 38)[38]).toBe('box');
  expect(reelStrip('none', 44, 38)[38]).toBe('none');
});
