import { expect, it, vi } from 'vitest';
import { initialDraughts, legalDraughtsMoves, type DraughtsState } from '@/lib/draughts-rules';
import { robotClockExpired, robotPlayerMove, robotRewardEligible, ROBOT_VOUCHER_DAYS, type RobotMatch } from '@/lib/draughts-robot-match';

const match = (state: DraughtsState = initialDraughts()): RobotMatch => ({ id: '11111111-1111-4111-8111-111111111111', user_id: '22222222-2222-4222-8222-222222222222', state, version: 0, status: 'playing', reward_eligible: true, level: 'hard', white_ms: 600000, black_ms: 600000, turn_at: new Date(1000).toISOString(), created_at: new Date(1000).toISOString(), prize_id: null });

it('a human victory grants the seven-day voucher, not a debit or random prize', () => {
  const state = { ...initialDraughts(), pieces: [{ x: 2, y: 5, side: 'white' as const, king: false }, { x: 1, y: 6, side: 'black' as const, king: false }], repetitions: [] };
  const result = robotPlayerMove(match(state), 42, 56, 2000);
  expect(result.state.winner).toBe('white');
  expect(ROBOT_VOUCHER_DAYS).toBe(7);
  expect(robotRewardEligible(result.state.winner, true, true, true)).toBe(true);
});
it('losing to the robot grants no prize and uses no wallet balance', () => {
  expect(robotRewardEligible('black', true, true, true)).toBe(false);
  const result = robotClockExpired(match(), 601000);
  expect(result?.state.winner).toBe('black');
  expect(result?.whiteMs).toBe(0);
});
it('a draw is not a human victory', () => { expect(robotRewardEligible('draw', true, true, true)).toBe(false); });
it('test attempts never become prize-eligible after switching the administrator setting', () => { expect(robotRewardEligible('white', false, true, true)).toBe(false); });
it('switching to test before settlement suppresses the new prize', () => { expect(robotRewardEligible('white', true, false, true)).toBe(false); });
it('a prize requires the players verified Free Fire account', () => { expect(robotRewardEligible('white', true, true, false)).toBe(false); });
it('rejects a forged or illegal player move before asking the robot', () => {
  const search = vi.fn();
  expect(() => robotPlayerMove(match(), 0, 63, 2000, search)).toThrow('Illegal move');
  expect(search).not.toHaveBeenCalled();
});
it('an elapsed human clock cannot be turned into a winning move', () => {
  const result = robotPlayerMove(match(), 0, 63, 601000);
  expect(result.state.winner).toBe('black');
});
it('the server supplies a legal complete robot turn and preserves the input board', () => {
  const old = match(), copy = JSON.stringify(old);
  const move = legalDraughtsMoves(old.state)[0];
  if (!move) throw new Error('No move');
  const result = robotPlayerMove(old, move.from, move.to, 2000);
  expect(result.state.turn).toBe('white');
  expect(result.whiteMs).toBe(599000);
  expect(result.state.pieces).toHaveLength(24);
  expect(JSON.stringify(old)).toBe(copy);
});