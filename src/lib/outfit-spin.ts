/** Rules of the flame wardrobe wheel shared by the entry screen, the flame page, Admin and tests. The database decides every real outcome. */
export const GARMENTS = ['hat', 'scarf', 'gloves', 'slippers'] as const;
export type Garment = (typeof GARMENTS)[number];
export const COIN_PRIZES = [5, 10, 15, 20, 30, 50] as const;
export type OutfitChances = { clothes: number; d110: number; d572: number; d999: number };
/** Still pictures the dressed flame can hold; the database stores the player's choice. */
export const FLAME_POSES = ['hello', 'hips', 'diamond', 'lean'] as const;
export type FlamePose = (typeof FLAME_POSES)[number];
export const isFlamePose = (value: unknown): value is FlamePose => typeof value === 'string' && (FLAME_POSES as readonly string[]).includes(value);
export type OutfitStatus = { enabled: boolean; freeDone: boolean; paid: number; costs: [number, number]; balance: number; owned: Garment[]; worn: Garment[]; pose: FlamePose };
export type OutfitResult = { outcome: string; diamonds: number; coins: number; item: Garment | null; cost: number; balance: number; paid: number; owned: Garment[] };
export type OutfitCell = { id: string; x: number; y: number; w: number; tone: 'grey' | 'purple' | 'gold' };

/** Hexagons of the owner's picture, in percent of the board; the order is the path the light travels. */
export const OUTFIT_CELLS: readonly OutfitCell[] = [
  { id: 'hat', x: 50.1, y: 12.1, w: 22.7, tone: 'grey' },
  { id: 'c10', x: 69.5, y: 23.9, w: 22.1, tone: 'grey' },
  { id: 'gloves', x: 88.6, y: 33.2, w: 21.3, tone: 'grey' },
  { id: 'd572', x: 70.9, y: 49.9, w: 29.3, tone: 'purple' },
  { id: 'c30', x: 88.6, y: 66.9, w: 21.2, tone: 'grey' },
  { id: 'c5', x: 69.2, y: 76.5, w: 22.9, tone: 'grey' },
  { id: 'slippers', x: 50.1, y: 87.9, w: 22.8, tone: 'grey' },
  { id: 'd110b', x: 50, y: 64.1, w: 24.2, tone: 'purple' },
  { id: 'c15', x: 30.8, y: 76.5, w: 23.4, tone: 'grey' },
  { id: 'c50', x: 11.5, y: 66.9, w: 21, tone: 'grey' },
  { id: 'd999', x: 28.8, y: 50, w: 29.1, tone: 'gold' },
  { id: 'scarf', x: 11.5, y: 33.1, w: 21, tone: 'grey' },
  { id: 'c20', x: 30.6, y: 23.8, w: 22.3, tone: 'grey' },
  { id: 'd110a', x: 50, y: 35.9, w: 24.1, tone: 'purple' },
];

export const isGarment = (value: unknown): value is Garment => typeof value === 'string' && (GARMENTS as readonly string[]).includes(value);
const garments = (value: unknown): Garment[] => (Array.isArray(value) ? GARMENTS.filter((item) => value.includes(item)) : []);

/** Outcome for a roll in [0, 100): 999, 572, 110, then a garment; everything else is coins. Mirrors outfit_spin_pick. */
export function pickOutfit(roll: number, c: OutfitChances): 'd999' | 'd572' | 'd110' | 'clothes' | 'coins' {
  if (roll < c.d999) return 'd999';
  if (roll < c.d999 + c.d572) return 'd572';
  if (roll < c.d999 + c.d572 + c.d110) return 'd110';
  if (roll < c.d999 + c.d572 + c.d110 + c.clothes) return 'clothes';
  return 'coins';
}
export const outfitChancesTotal = (c: OutfitChances) => c.clothes + c.d110 + c.d572 + c.d999;
export function validOutfitChances(c: OutfitChances): boolean {
  return [c.clothes, c.d110, c.d572, c.d999].every((value) => Number.isFinite(value) && value >= 0) && outfitChancesTotal(c) <= 100;
}
/** Diamonds given away per spin on average. */
export const averageOutfitDiamonds = (c: OutfitChances) => (c.d110 * 110 + c.d572 * 572 + c.d999 * 999) / 100;

/** What the next spin of the day costs: free first, then the two paid prices, then nothing more. */
export function nextSpin(status: Pick<OutfitStatus, 'freeDone' | 'paid' | 'costs'>): { cost: number } | null {
  if (!status.freeDone) return { cost: 0 };
  const cost = status.costs[status.paid];
  return status.paid < 2 && cost !== undefined ? { cost } : null;
}

/** The hexagon a database outcome lands on; the two 110 cells are interchangeable. */
export function cellIndex(outcome: string, pick = 0): number {
  const id = outcome === 'd110' ? (pick % 2 === 0 ? 'd110a' : 'd110b') : outcome;
  return OUTFIT_CELLS.findIndex((cell) => cell.id === id);
}
/** Cells the light visits: `loops` full rounds from `start`, then on to the target. */
export function hopPath(start: number, target: number, loops = 2): number[] {
  const n = OUTFIT_CELLS.length, path: number[] = [];
  const steps = loops * n + ((target - start) % n + n) % n;
  for (let i = 1; i <= Math.max(steps, n); i++) path.push((start + i) % n);
  return path;
}
/** Pause before each hop: quick at first, slowing over the last ten. */
export const hopDelay = (index: number, total: number) => { const left = total - index; return left > 10 ? 55 : 55 + (11 - left) * 34; };

/** Which picture of the flame matches the worn garments: letters in the fixed order hat, scarf, gloves, slippers. */
export function outfitKey(worn: readonly string[]): string {
  return (worn.includes('hat') ? 'h' : '') + (worn.includes('scarf') ? 's' : '') + (worn.includes('gloves') ? 'g' : '') + (worn.includes('slippers') ? 'p' : '');
}

export function asOutfitStatus(value: unknown): OutfitStatus | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const costs = v['costs'], paid = v['paid'], balance = v['balance'];
  if (typeof v['enabled'] !== 'boolean' || typeof paid !== 'number' || !Array.isArray(costs)) return null;
  const a = costs[0], b = costs[1];
  if (typeof a !== 'number' || typeof b !== 'number' || a <= 0 || b <= 0) return null;
  return { enabled: v['enabled'], freeDone: v['freeDone'] === true, paid, costs: [a, b], balance: typeof balance === 'number' ? balance : 0, owned: garments(v['owned']), worn: garments(v['worn']), pose: isFlamePose(v['pose']) ? v['pose'] : 'hello' };
}
export function asOutfitResult(value: unknown): OutfitResult | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const outcome = v['outcome'], diamonds = v['diamonds'], coins = v['coins'], balance = v['balance'], paid = v['paid'], cost = v['cost'];
  if (typeof outcome !== 'string' || cellIndex(outcome) < 0 || typeof diamonds !== 'number' || typeof coins !== 'number' || typeof balance !== 'number') return null;
  return { outcome, diamonds, coins, item: isGarment(v['item']) ? v['item'] : null, cost: typeof cost === 'number' ? cost : 0, balance, paid: typeof paid === 'number' ? paid : 0, owned: garments(v['owned']) };
}
