/** Prizes the wheel really has a sector for; the database accepts only these. */
export const WHEEL_GIFT_PRIZES = [110, 572] as const;

export type WheelPlayer = { id: string; ff_uid: string | null; ff_nickname: string | null };

/** Finds players by Free Fire ID or name, case-insensitively; empty text lists the first ones. */
export function filterWheelPlayers<T extends WheelPlayer>(players: T[], text: string, limit = 8): T[] {
  const q = text.trim().toLowerCase();
  const hit = q ? players.filter(p => (p.ff_uid ?? '').includes(q) || (p.ff_nickname ?? '').toLowerCase().includes(q)) : players;
  return hit.slice(0, limit);
}
