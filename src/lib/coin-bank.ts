/** F coins: caught in the daily reaction training, kept in the bank and staked 1 vs 1 at draughts. They are never diamonds. */
export const MAX_COIN_STAKE = 100_000;
export const STAKE_PRESETS = [1, 3, 5, 10] as const;
/** At most this many coins are drawn inside the bank, however many it holds. */
export const BANK_PILE_MAX = 30;

/** 950 → "950", 1000 → "1K", 1500 → "1,5K", 2 300 000 → "2,3M". */
export function formatCoins(value: number): string {
  const n = Math.max(0, Math.floor(value));
  if (n < 1000) return String(n);
  const [unit, size] = n >= 1_000_000 ? ['M', 1_000_000] as const : ['K', 1000] as const;
  const tenths = Math.floor((n / size) * 10) / 10;
  return `${tenths >= 100 || Number.isInteger(tenths) ? Math.floor(tenths) : String(tenths).replace('.', ',')}${unit}`;
}

/** How many coins the bank shows: none when empty, every coin while few, then slowly fuller. */
export function bankPileCount(balance: number): number {
  const n = Math.max(0, Math.floor(balance));
  if (n <= 12) return n;
  return Math.min(BANK_PILE_MAX, Math.round(12 + 7 * Math.log10(n / 12)));
}

const ROWS = [6, 5, 6, 5, 6, 2];
/** Where coin number i rests inside the bank, in percent of the picture; rows fill from the bottom. */
export function pileSpot(index: number): { x: number; y: number; turn: number } {
  let i = Math.max(0, index) % BANK_PILE_MAX, row = 0;
  while (i >= ROWS[row]!) { i -= ROWS[row]!; row += 1; }
  const count = ROWS[row]!;
  return { x: 50 + (i - (count - 1) / 2) * 9.6 + (((index * 37) % 7) - 3) * 0.5, y: 75 - row * 6.6, turn: ((index * 53) % 50) - 25 };
}

/** A stake is a whole number of coins the player really owns. */
export function canStake(balance: number, stake: number): boolean {
  return Number.isInteger(stake) && stake >= 1 && stake <= MAX_COIN_STAKE && stake <= balance;
}
