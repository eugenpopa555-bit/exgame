/** Connecting two phones to one translated conversation by a short code. Shared by the pages and the server. */
export const ROOM_CODE_PATTERN = /^[1-9][0-9]{5}$/;
/** How long a fresh code waits for the other person. */
export const ROOM_WAIT_MS = 15 * 60_000;
/** Once someone has entered, the code keeps working this long so a dropped call can be restarted. */
export const ROOM_LIVE_MS = 2 * 60 * 60_000;
/** Wrong or repeated codes one phone or network may try in ten minutes. */
export const ROOM_JOIN_TRIES = 10;
/** Codes one player or visitor may create per day. */
export const ROOM_CREATE_DAILY = 20;

/** Reads what a person typed or pasted: spaces and dashes are ignored, anything else is refused. */
export function normalizeRoomCode(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const code = String(value).replace(/[\s-]+/g, '');
  return ROOM_CODE_PATTERN.test(code) ? code : null;
}

/** "123 456": easier to read aloud than six digits in a row. */
export function formatRoomCode(code: string) { return `${code.slice(0, 3)} ${code.slice(3)}`; }

export type RoomRow = { expires_at: string };
/** A code opens the conversation only until its time runs out. */
export function roomJoinable(row: RoomRow | null | undefined, now: number): row is RoomRow {
  if (!row) return false;
  const until = Date.parse(row.expires_at);
  return Number.isFinite(until) && until > now;
}

/** The short address the other person types in a browser: exgame.app/cod, in any letter case. */
export function roomShortPath(path: string) { return path.replace(/\/+$/, '').toLowerCase() === '/cod'; }
/** The address the other person opens; the code can ride along so they only press one button. */
export function roomJoinPath(code?: string) { return code ? `/cod?c=${code}` : '/cod'; }
