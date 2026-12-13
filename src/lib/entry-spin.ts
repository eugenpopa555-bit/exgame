/** Rules of the daily entry spin shared by the gate, Admin and tests. The database function entry_spin_pick decides real outcomes with the same order. */
export type EntryOutcome = 'none' | 'd1' | 'd5' | 'd10' | 'box';
export type EntryChances = { one: number; five: number; ten: number; box: number };
export type EntryStatus = { enabled: boolean; cost: number; freeDone: boolean; paidDone: boolean; balance: number };
export type EntryBadge = 'verified' | 'vip';
/** A box holds either a footballer photo the player does not own yet or a timed profile badge. */
export type EntryResult = { outcome: EntryOutcome; diamonds: number; card: string | null; badge: EntryBadge | null; days: number; cost: number; balance: number };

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

/** The reel strip: random symbols with the decided outcome at the stop position. */
export function reelStrip(outcome: EntryOutcome, length: number, stop: number, random: () => number = Math.random): EntryOutcome[] {
  const pool: EntryOutcome[] = ['d1', 'box', 'd5', 'd10', 'd1', 'none', 'd5', 'box'];
  const strip = Array.from({ length }, () => pool[Math.floor(random() * pool.length)] ?? 'd1');
  strip[stop] = outcome;
  return strip;
}
