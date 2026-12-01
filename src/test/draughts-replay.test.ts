import { expect, it } from 'vitest';
import { applyBotTurn, searchDraughtsBot } from '@/lib/draughts-bot';
import { applyDraughtsMove, initialDraughts, legalDraughtsMoves, type DraughtsState } from '@/lib/draughts-rules';
import { draughtsReplaySteps, draughtsTransition, robotThinkMs } from '@/lib/draughts-replay';

const position = (pieces: DraughtsState['pieces'], turn: DraughtsState['turn'] = 'black'): DraughtsState => ({ ...initialDraughts(), pieces, turn, repetitions: [] });

it('robot double capture is shown as two separate steps ending on the confirmed position', () => {
  const s = position([{ x: 6, y: 5, side: 'black', king: false }, { x: 5, y: 4, side: 'white', king: false }, { x: 3, y: 2, side: 'white', king: false }, { x: 0, y: 0, side: 'white', king: false }]);
  const target = applyBotTurn(s, searchDraughtsBot(s).moves);
  const steps = draughtsReplaySteps(s, target);
  expect(steps).toHaveLength(2);
  expect(steps?.[0]?.turn).toBe('black');
  expect(steps?.[0]?.pieces).toHaveLength(4);
  expect(steps?.[1]?.pieces).toEqual(target.pieces);
});
it('a simple robot reply is one step and an unchanged position needs none', () => {
  const opening = legalDraughtsMoves(initialDraughts())[0]!;
  const afterPlayer = applyDraughtsMove(initialDraughts(), opening.from, opening.to);
  const reply = legalDraughtsMoves(afterPlayer)[0]!;
  const target = applyDraughtsMove(afterPlayer, reply.from, reply.to);
  expect(draughtsReplaySteps(afterPlayer, target)).toHaveLength(1);
  expect(draughtsReplaySteps(afterPlayer, afterPlayer)).toEqual([]);
});
it('a position no legal turn explains is never replayed', () => {
  const opening = legalDraughtsMoves(initialDraughts())[0]!;
  const afterPlayer = applyDraughtsMove(initialDraughts(), opening.from, opening.to);
  const forged = { ...afterPlayer, turn: 'white' as const, pieces: afterPlayer.pieces.slice(0, 20) };
  expect(draughtsReplaySteps(afterPlayer, forged)).toBeNull();
});
it('the board slides the moved piece and fades only the captured ones', () => {
  const s = position([{ x: 6, y: 5, side: 'black', king: false }, { x: 5, y: 4, side: 'white', king: false }, { x: 0, y: 0, side: 'white', king: false }]);
  const next = applyDraughtsMove(s, 46, 28);
  expect(draughtsTransition(s, next)).toEqual({ from: 46, to: 28, removed: [{ x: 5, y: 4, side: 'white', king: false }] });
  expect(draughtsTransition(next, initialDraughts())).toBeNull();
  expect(draughtsTransition(s, s)).toBeNull();
});
it('the robot hesitates longer over a real choice than over a forced reply', () => {
  expect(robotThinkMs(1, true, () => 1)).toBeLessThan(robotThinkMs(7, false, () => 0));
  expect(robotThinkMs(7, false, () => 1)).toBeLessThanOrEqual(1900);
});
