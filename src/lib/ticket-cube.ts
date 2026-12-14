/** Rules of the daily ticket cube and the ticket exchange shared by the gate, the exchange page, Admin and tests. The database decides every real outcome. */
export type CubeChances = { two: number; three: number; four: number; five: number };
export type CubeStatus = { enabled: boolean; done: boolean; tickets: number; rateTickets: number; rateDiamonds: number; wallet: number };
export type CubeResult = { won: number; tickets: number; done: boolean };
export type ExchangeResult = { spent: number; diamonds: number; tickets: number; wallet: number };
export const CUBE_MAX = 5;

/** Tickets for a roll in [0, 100): 5, then 4, 3, 2; everything else is the guaranteed single ticket. Mirrors ticket_cube_pick. */
export function pickCubeTickets(roll: number, c: CubeChances): number {
  if (roll < c.five) return 5;
  if (roll < c.five + c.four) return 4;
  if (roll < c.five + c.four + c.three) return 3;
  if (roll < c.five + c.four + c.three + c.two) return 2;
  return 1;
}
export const cubeChancesTotal = (c: CubeChances) => c.two + c.three + c.four + c.five;
/** Chances never add up to more than 100; what is left is the single ticket everyone gets. */
export function validCubeChances(c: CubeChances): boolean {
  return [c.two, c.three, c.four, c.five].every((value) => Number.isFinite(value) && value >= 0) && cubeChancesTotal(c) <= 100;
}
/** Tickets handed out per opening on average. */
export const averageTickets = (c: CubeChances) => (100 - cubeChancesTotal(c) + c.two * 2 + c.three * 3 + c.four * 4 + c.five * 5) / 100;

/** Only whole lots can be exchanged (10 tickets = 5 diamonds by default). */
export const exchangeLots = (tickets: number, rateTickets: number) => (rateTickets > 0 ? Math.max(0, Math.floor(tickets / rateTickets)) : 0);
/** Tickets still missing until the next whole lot. */
export const ticketsToNextLot = (tickets: number, rateTickets: number) => (rateTickets > 0 ? rateTickets - (Math.max(0, tickets) % rateTickets) : 0);

export function asCubeStatus(value: unknown): CubeStatus | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const n = (key: string) => (typeof v[key] === 'number' ? (v[key] as number) : null);
  const tickets = n('tickets'), rateTickets = n('rateTickets'), rateDiamonds = n('rateDiamonds');
  if (typeof v['enabled'] !== 'boolean' || tickets === null || rateTickets === null || rateDiamonds === null) return null;
  return { enabled: v['enabled'], done: v['done'] === true, tickets, rateTickets, rateDiamonds, wallet: n('wallet') ?? 0 };
}
export function asCubeResult(value: unknown): CubeResult | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const won = v['won'], tickets = v['tickets'];
  if (typeof won !== 'number' || !Number.isInteger(won) || won < 1 || won > CUBE_MAX || typeof tickets !== 'number') return null;
  return { won, tickets, done: v['done'] !== false };
}
export function asExchangeResult(value: unknown): ExchangeResult | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const spent = v['spent'], diamonds = v['diamonds'], tickets = v['tickets'], wallet = v['wallet'];
  if (typeof spent !== 'number' || typeof diamonds !== 'number' || typeof tickets !== 'number' || typeof wallet !== 'number') return null;
  return { spent, diamonds, tickets, wallet };
}
