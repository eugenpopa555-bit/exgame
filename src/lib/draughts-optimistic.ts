import { applyDraughtsMove, type DraughtsState } from './draughts-rules';

/** The player's own move, drawn at once while the server still confirms it. Display only: the server decides. */
export type PendingMove = { room: string; version: number; state: DraughtsState };
type RoomRevision = { id: string; version: number };

/** True while the server has not yet reached the revision the pending move leads to. */
export function isAhead(room: RoomRevision | undefined, pending: PendingMove | null): pending is PendingMove {
  return !!pending && !!room && pending.room === room.id && pending.version > room.version;
}

/**
 * The position to draw. The pending one stays through the confirming read of the same revision,
 * so a late or repeated read never moves the piece back or replays its slide.
 */
export function shownDraughts(room: RoomRevision | undefined, confirmed: DraughtsState | undefined, pending: PendingMove | null): DraughtsState | undefined {
  return pending && room && pending.room === room.id && pending.version >= room.version ? pending.state : confirmed;
}

/** Applies one legal move on top of what is shown; throws on an illegal one, exactly like the server. */
export function nextPending(room: RoomRevision, confirmed: DraughtsState, pending: PendingMove | null, from: number, to: number): PendingMove {
  const base = isAhead(room, pending) ? pending : { room: room.id, version: room.version, state: confirmed };
  return { room: room.id, version: base.version + 1, state: applyDraughtsMove(base.state, from, to) };
}
