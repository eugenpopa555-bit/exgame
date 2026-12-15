import { expect, it } from 'vitest';
import { averageDiamonds, entryStage, pickEntryOutcome, placeReelOutcome, reelStrip, validChances, type EntryOutcome } from '@/lib/entry-spin';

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

it('identical-looking prizes never sit beside each other, even with a constant random source', () => {
  const group = (kind: EntryOutcome | undefined) => kind === 'd1' || kind === 'd5' ? 'diamond' : kind;
  const outcomes: EntryOutcome[] = ['none', 'd1', 'd5', 'd10', 'box'];
  for (const outcome of outcomes) for (const roll of [0, 0.3, 0.99]) {
    const strip = reelStrip(outcome, 32, 27, () => roll);
    expect(strip[27]).toBe(outcome);
    for (let i = 1; i < strip.length; i++) expect(group(strip[i])).not.toBe(group(strip[i - 1]));
  }
});

it('inserting a real result preserves its stop and repairs both neighbouring symbols', () => {
  const original = reelStrip('d5', 32, 2, () => 0.3);
  original[26] = 'box'; original[28] = 'box';
  const strip = placeReelOutcome(original, 'box', 27, () => 0);
  expect(strip[27]).toBe('box');
  expect(strip[26]).not.toBe('box'); expect(strip[28]).not.toBe('box');
  expect(strip.slice(0, 5)).toEqual(original.slice(0, 5));
});

it('ticks once per passing symbol, slowing down and ending before the reel stops', async () => {
  const { reelTickTimes } = await import('@/lib/entry-spin');
  const times = reelTickTimes(25, 4600);
  expect(times.length).toBeGreaterThan(15);
  expect(times.length).toBeLessThanOrEqual(25);
  expect(times[0]).toBeGreaterThanOrEqual(0);
  expect(times[times.length - 1]).toBeLessThan(4600);
  const gaps = times.slice(1).map((at, i) => at - (times[i] ?? 0));
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(44);
  // The last tick comes much later after its neighbour than the first ones: the reel is slowing.
  expect(gaps[gaps.length - 1] ?? 0).toBeGreaterThan((gaps[0] ?? 0) * 4);
});
