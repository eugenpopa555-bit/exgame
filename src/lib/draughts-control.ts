import { useSyncExternalStore } from 'react';
import type { CheckerMove } from './draughts-rules';

/** How the player moves pieces: by swiping a piece towards its destination, or by tapping piece then square. */
export type DraughtsControl = 'swipe' | 'tap';
const KEY = 'ex-draughts-control';
const listeners = new Set<() => void>();
export const parseDraughtsControl = (raw: unknown): DraughtsControl => raw === 'tap' ? 'tap' : 'swipe';
const read = (): DraughtsControl => { try { return parseDraughtsControl(localStorage.getItem(KEY)); } catch { return 'swipe'; } };
export function setDraughtsControl(mode: DraughtsControl) {
  try { localStorage.setItem(KEY, mode); } catch { /* preference stays for this visit only */ }
  current = mode; listeners.forEach(notify => notify());
}
let current: DraughtsControl | null = null;
const subscribe = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };
export const useDraughtsControl = () => useSyncExternalStore(subscribe, () => current ??= read(), () => 'swipe' as const);

/** Shortest swipe, in squares, that counts as a move rather than a tap. */
export const SWIPE_MIN = 0.35;
/**
 * Picks the legal move a swipe points at. dx/dy are in squares in board coordinates (+x towards file h, +y towards rank 8).
 * An ambiguous swipe (two possible diagonals) returns null, so a piece never moves somewhere the player did not point.
 */
export function swipeTarget(moves: CheckerMove[], from: number, dx: number, dy: number): CheckerMove | null {
  const length = Math.max(Math.abs(dx), Math.abs(dy));
  if (!(length >= SWIPE_MIN)) return null;
  const fx = from % 8, fy = Math.floor(from / 8), weak = length * 0.3;
  const sx = Math.abs(dx) < weak ? 0 : Math.sign(dx), sy = Math.abs(dy) < weak ? 0 : Math.sign(dy);
  const fits = moves.filter(move => move.from === from).map(move => ({ move, mx: (move.to % 8) - fx, my: Math.floor(move.to / 8) - fy }))
    .filter(c => (!sx || Math.sign(c.mx) === sx) && (!sy || Math.sign(c.my) === sy));
  const first = fits[0];
  if (!first || fits.some(c => Math.sign(c.mx) !== Math.sign(first.mx) || Math.sign(c.my) !== Math.sign(first.my))) return null;
  return fits.reduce((best, c) => Math.abs(Math.abs(c.mx) - length) < Math.abs(Math.abs(best.mx) - length) ? c : best, first).move;
}

/**
 * Which robot screen to show. A finished match is shown only when it was played during this visit and its
 * result was not closed; otherwise the player lands on the level choice instead of an old result.
 */
export function robotMatchView(status: string | undefined, id: string | undefined, playedId: string | null, dismissedId: string | null): 'lobby' | 'board' {
  if (status === 'playing') return 'board';
  return status === 'finished' && !!id && id === playedId && id !== dismissedId ? 'board' : 'lobby';
}
