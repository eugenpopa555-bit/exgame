/** Rules of the daily entry spin shared by the gate, Admin and tests. The database function entry_spin_pick decides real outcomes with the same order. */
export type EntryOutcome = 'none' | 'd1' | 'd5' | 'd10' | 'box';
export type EntryChances = { one: number; five: number; ten: number; box: number };
export type EntryStatus = { enabled: boolean; cost: number; freeDone: boolean; paidDone: boolean; balance: number };
export type EntryBadge = 'verified' | 'vip';
/** A box holds either a footballer photo the player does not own yet or a timed profile badge. */
export type EntryResult = { outcome: EntryOutcome; diamonds: number; card: string | null; badge: EntryBadge | null; days: number; cost: number; balance: number; freeDone: boolean };

export const ENTRY_DIAMONDS: Record<EntryOutcome, number> = { none: 0, d1: 1, d5: 5, d10: 10, box: 0 };

/** The outcome for a roll in [0, 100): 10, then 5, then 1 diamond, then the box; the rest wins nothing. */
export function pickEntryOutcome(roll: number, c: EntryChances): EntryOutcome {
  if (roll < c.ten) return 'd10';
  if (roll < c.ten + c.five) return 'd5';
  if (roll < c.ten + c.five + c.one) return 'd1';
  if (roll < c.ten + c.five + c.one + c.box) return 'box';
  return 'none';
}

export const chancesTotal = (c: EntryChances) => c.one + c.five + c.ten + c.box;
/** Chances are whole or fractional percentages that never add up to more than 100. */
export function validChances(c: EntryChances): boolean {
  return [c.one, c.five, c.ten, c.box].every((value) => Number.isFinite(value) && value >= 0) && chancesTotal(c) <= 100;
}
/** Diamonds the owner gives away per spin on average. */
export const averageDiamonds = (c: EntryChances) => (c.one * 1 + c.five * 5 + c.ten * 10) / 100;

/** What the gate shows at entry: the free spin, the paid offer the player can afford, or nothing. */
export function entryStage(s: EntryStatus | null | undefined): 'free' | 'offer' | null {
  if (!s?.enabled) return null;
  if (!s.freeDone) return 'free';
  return !s.paidDone && s.balance >= s.cost ? 'offer' : null;
}

const reelGroup = (kind: EntryOutcome | undefined) => kind === 'd1' || kind === 'd5' ? 'diamond' : kind;

/** Keep the server's stop symbol and separate identical-looking neighbours, including the two single diamonds. */
export function placeReelOutcome(symbols: EntryOutcome[], outcome: EntryOutcome, stop: number, random: () => number = Math.random): EntryOutcome[] {
  const pool: EntryOutcome[] = ['d1', 'box', 'd5', 'd10', 'none'];
  const strip = [...symbols];
  strip[stop] = outcome;
  for (let i = 0; i < strip.length; i++) {
    if (i === stop) continue;
    const previous = reelGroup(strip[i - 1]);
    const next = i === stop - 1 ? reelGroup(outcome) : undefined;
    if (reelGroup(strip[i]) !== previous && reelGroup(strip[i]) !== next) continue;
    const choices = pool.filter((kind) => reelGroup(kind) !== previous && reelGroup(kind) !== next);
    strip[i] = choices[Math.floor(random() * choices.length)] ?? choices[0] ?? 'none';
  }
  return strip;
}

/** Display-only symbols never affect the real outcome or its chances. */
export function reelStrip(outcome: EntryOutcome, length: number, stop: number, random: () => number = Math.random): EntryOutcome[] {
  const pool: EntryOutcome[] = ['d1', 'box', 'd5', 'd10', 'd1', 'none', 'd5', 'box'];
  const strip = Array.from({ length }, () => pool[Math.floor(random() * pool.length)] ?? 'd1');
  return placeReelOutcome(strip, outcome, stop, random);
}

/** The reel's slow-down curve, shared by the picture (CSS) and the ticking sound. */
export const REEL_EASE = [0.1, 0.62, 0.08, 1] as const;

/**
 * When each symbol passes the pointer, in milliseconds from the start of a spin that crosses `cells` symbols in `ms`.
 * Ticks closer than `gap` ms are dropped, so the fast start does not turn into a buzz.
 */
export function reelTickTimes(cells: number, ms: number, gap = 45): number[] {
  const [x1, y1, x2, y2] = REEL_EASE;
  const curve = (a: number, b: number, t: number) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
  const times: number[] = [];
  for (let cell = 1; cell <= cells; cell += 1) {
    // The pointer sits mid-symbol, so a new symbol arrives half a cell before each whole step.
    const progress = (cell - 0.5) / cells;
    let low = 0, high = 1;
    for (let i = 0; i < 30; i += 1) { const mid = (low + high) / 2; if (curve(y1, y2, mid) < progress) low = mid; else high = mid; }
    const at = curve(x1, x2, (low + high) / 2) * ms;
    if (!times.length || at - (times[times.length - 1] ?? 0) >= gap) times.push(Math.round(at));
  }
  return times;
}
