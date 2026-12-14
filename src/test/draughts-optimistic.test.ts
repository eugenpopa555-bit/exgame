import { expect, it } from 'vitest';
import { applyDraughtsMove, initialDraughts, legalDraughtsMoves, type DraughtsState } from '@/lib/draughts-rules';
import { isAhead, nextPending, shownDraughts } from '@/lib/draughts-optimistic';

const room = { id: 'r1', version: 4 };
const position = (pieces: DraughtsState['pieces'], turn: DraughtsState['turn']): DraughtsState => ({ ...initialDraughts(), pieces, turn, repetitions: [] });

it('a move is shown at once, before the server confirms it', () => {
  const start = initialDraughts(), move = legalDraughtsMoves(start)[0]!;
  const pending = nextPending(room, start, null, move.from, move.to);
  expect(pending.version).toBe(5);
  expect(isAhead(room, pending)).toBe(true);
  expect(shownDraughts(room, start, pending)).toEqual(applyDraughtsMove(start, move.from, move.to));
  expect(shownDraughts(room, start, pending)?.turn).toBe('black');
});

it('a late read of the old position does not move the piece back, and the confirming read keeps it in place', () => {
  const start = initialDraughts(), move = legalDraughtsMoves(start)[0]!;
  const pending = nextPending(room, start, null, move.from, move.to);
  expect(shownDraughts({ id: 'r1', version: 4 }, start, pending)).toBe(pending.state);
  expect(shownDraughts({ id: 'r1', version: 5 }, applyDraughtsMove(start, move.from, move.to), pending)).toBe(pending.state);
  expect(isAhead({ id: 'r1', version: 5 }, pending)).toBe(false);
});

it('the server position wins once it is newer, or in another room', () => {
  const start = initialDraughts(), move = legalDraughtsMoves(start)[0]!;
  const pending = nextPending(room, start, null, move.from, move.to);
  const newer = initialDraughts();
  expect(shownDraughts({ id: 'r1', version: 6 }, newer, pending)).toBe(newer);
  expect(shownDraughts({ id: 'r2', version: 0 }, newer, pending)).toBe(newer);
  expect(shownDraughts(room, start, null)).toBe(start);
});

it('a capture chain continues immediately on top of the unconfirmed first jump', () => {
  const s = position([{ x: 1, y: 0, side: 'white', king: false }, { x: 2, y: 1, side: 'black', king: false }, { x: 4, y: 3, side: 'black', king: false }, { x: 7, y: 7, side: 'black', king: false }], 'white');
  const first = nextPending(room, s, null, 1, 19);
  expect(first.state.turn).toBe('white');
  expect(first.state.forced).toBe(19);
  const second = nextPending(room, s, first, 19, 37);
  expect(second.version).toBe(6);
  expect(second.state.turn).toBe('black');
  expect(second.state.pieces).toHaveLength(2);
});

it('an illegal move is refused locally just as the server would refuse it', () => {
  expect(() => nextPending(room, initialDraughts(), null, 0, 63)).toThrow('Illegal move');
});
