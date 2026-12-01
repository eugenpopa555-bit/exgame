import { expect, it } from 'vitest';
import { applyBotTurn, searchDraughtsBot } from '@/lib/draughts-bot';
import { applyDraughtsMove, initialDraughts, legalDraughtsMoves, type DraughtsState } from '@/lib/draughts-rules';
import { botSessionKey, newBotSession, parseBotSession } from '@/lib/draughts-bot-session';

const position = (pieces: DraughtsState['pieces'], turn: DraughtsState['turn'] = 'black'): DraughtsState => ({ ...initialDraughts(), pieces, turn, repetitions: [] });
it('robot plays legal moves without adding pieces or changing its input', () => {
  const start = initialDraughts(); const copy = JSON.stringify(start);
  const result = searchDraughtsBot(start, { timeMs: 1200, maxDepth: 3 });
  expect(result.depth).toBeGreaterThanOrEqual(2);
  expect(result.moves.length).toBeGreaterThan(0);
  expect(legalDraughtsMoves(start)).toContainEqual(result.moves[0]);
  expect(applyBotTurn(start, result.moves).pieces).toHaveLength(24);
  expect(JSON.stringify(start)).toBe(copy);
});
it('robot completes the forced winning multi-capture instead of skipping a piece', () => {
  const s = position([{ x: 6, y: 5, side: 'black', king: false }, { x: 5, y: 4, side: 'white', king: false }, { x: 3, y: 2, side: 'white', king: false }]);
  const result = searchDraughtsBot(s);
  expect(result.moves).toEqual([{ from: 46, to: 28, capture: 37 }, { from: 28, to: 10, capture: 19 }]);
  expect(applyBotTurn(s, result.moves).winner).toBe('black');
});
it('expert robot avoids an immediate losing capture trap', () => {
  const s = position([{ x: 2, y: 5, side: 'black', king: false }, { x: 0, y: 3, side: 'white', king: false }]);
  const result = searchDraughtsBot(s, { maxDepth: 4 });
  expect(result.moves[0]).toEqual({ from: 42, to: 35, capture: null });
});
it('a human can defeat the difficult robot; it cannot escape a forced loss or resurrect', () => {
  const s = position([{ x: 0, y: 7, side: 'black', king: false }, { x: 2, y: 5, side: 'white', king: false }]);
  const result = searchDraughtsBot(s);
  const after = applyBotTurn(s, result.moves);
  expect(result.moves[0]).toEqual({ from: 56, to: 49, capture: null });
  expect(applyDraughtsMove(after, 42, 56).winner).toBe('white');
  expect(searchDraughtsBot(applyDraughtsMove(after, 42, 56)).moves).toEqual([]);
});
it('robot promotes during a capture and continues with Russian flying-king rules', () => {
  const s = position([{ x: 1, y: 5, side: 'white', king: false }, { x: 2, y: 6, side: 'black', king: false }, { x: 5, y: 5, side: 'black', king: false }], 'white');
  const result = searchDraughtsBot(s);
  expect(result.moves[0]).toEqual({ from: 41, to: 59, capture: 50 });
  const after = applyBotTurn(s, result.moves);
  expect(after.winner).toBe('white'); expect(after.pieces[0]?.king).toBe(true);
});
it('account-scoped local practice resumes without resetting clocks or accessing prizes', () => {
  const session = newBotSession(); session.started = true; session.whiteMs = 595000;
  const move = legalDraughtsMoves(session.state)[0]; if (!move) throw Error('No move');
  session.state = applyDraughtsMove(session.state, move.from, move.to);
  expect(parseBotSession(JSON.stringify(session))).toEqual(session);
  expect(botSessionKey('alice')).not.toBe(botSessionKey('bob'));
  expect(parseBotSession('{broken')).toBeNull();
  expect(parseBotSession(JSON.stringify({ ...session, whiteMs: 700000 }))).toBeNull();
});
it('easy robot still thinks: it only varies between moves rated close to the best one', async () => {
  const { DRAUGHTS_LEVELS } = await import('@/lib/draughts-bot');
  const start = initialDraughts(), easy = DRAUGHTS_LEVELS.easy;
  const best = searchDraughtsBot(start, { ...easy, margin: 0 });
  expect(searchDraughtsBot(start, { ...easy, random: () => 0 }).moves).toEqual(best.moves);
  expect(searchDraughtsBot(start, { ...easy, random: () => 0.999 }).depth).toBe(best.depth);
  // A hanging piece is taken and a losing trap avoided on every roll.
  const capture = position([{ x: 6, y: 5, side: 'black', king: false }, { x: 5, y: 4, side: 'white', king: false }, { x: 3, y: 2, side: 'white', king: false }]);
  const trap = position([{ x: 2, y: 5, side: 'black', king: false }, { x: 0, y: 3, side: 'white', king: false }]);
  for (const roll of [0, 0.5, 0.999]) {
    expect(applyBotTurn(capture, searchDraughtsBot(capture, { ...easy, random: () => roll }).moves).winner).toBe('black');
    expect(searchDraughtsBot(trap, { ...easy, random: () => roll }).moves[0]).toEqual({ from: 42, to: 35, capture: null });
  }
});
it('hard robot keeps the full search and an unknown level never weakens it', async () => {
  const { DRAUGHTS_LEVELS, parseDraughtsLevel } = await import('@/lib/draughts-bot');
  expect(DRAUGHTS_LEVELS.hard).toEqual({});
  expect(parseDraughtsLevel('easy')).toBe('easy');
  expect(parseDraughtsLevel('anything')).toBe('hard');
});
