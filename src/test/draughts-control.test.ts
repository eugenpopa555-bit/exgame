import { expect, it } from 'vitest';
import { parseDraughtsControl, robotMatchView, swipeTarget } from '@/lib/draughts-control';
import { initialDraughts, legalDraughtsMoves } from '@/lib/draughts-rules';

const moves = legalDraughtsMoves(initialDraughts());
const from = moves.find(m => moves.filter(o => o.from === m.from).length === 2)!.from;
const own = moves.filter(m => m.from === from);
const right = own.find(m => m.to % 8 > from % 8)!, left = own.find(m => m.to % 8 < from % 8)!;

it('moves the piece towards the side the finger swiped', () => {
  expect(swipeTarget(moves, from, 0.8, 0.9)).toEqual(right);
  expect(swipeTarget(moves, from, -0.8, 0.9)).toEqual(left);
});
it('treats a tiny movement as a tap, not a move', () => {
  expect(swipeTarget(moves, from, 0.1, 0.1)).toBe(null);
});
it('does not guess when a straight swipe could mean two squares', () => {
  expect(swipeTarget(moves, from, 0, 1)).toBe(null);
});
it('never moves backwards or to an illegal square', () => {
  expect(swipeTarget(moves, from, 0.8, -0.9)).toBe(null);
});
it('plays the only possible move on a straight swipe', () => {
  expect(swipeTarget([right], from, 0, 1)).toEqual(right);
});
it('defaults to swipe and keeps a chosen tap mode', () => {
  expect(parseDraughtsControl(null)).toBe('swipe');
  expect(parseDraughtsControl('tap')).toBe('tap');
});
it('opens the level choice instead of an old result when entering', () => {
  expect(robotMatchView('finished', 'a', null, null)).toBe('lobby');
});
it('shows the result of the game just played until it is closed', () => {
  expect(robotMatchView('finished', 'a', 'a', null)).toBe('board');
  expect(robotMatchView('finished', 'a', 'a', 'a')).toBe('lobby');
});
it('always returns to a game still in progress', () => {
  expect(robotMatchView('playing', 'a', null, 'a')).toBe('board');
});
