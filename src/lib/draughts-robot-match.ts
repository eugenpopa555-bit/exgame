import { z } from 'zod';
import { applyDraughtsMove, type DraughtsState } from './draughts-rules';
import { applyBotTurn, DRAUGHTS_LEVELS, searchDraughtsBot } from './draughts-bot';
import { draughtsPracticeStateSchema } from './draughts-bot-session';

export const ROBOT_VOUCHER_LABEL = 'Voucher săptămânal';
export const ROBOT_VOUCHER_DAYS = 7;
export const ROBOT_VOUCHER_DIAMONDS = 450;
export const robotMatchSchema = z.object({
  id: z.string().uuid(), user_id: z.string().uuid(), state: draughtsPracticeStateSchema,
  version: z.number().int().nonnegative(), status: z.enum(['playing', 'finished', 'closed']),
  reward_eligible: z.boolean(), level: z.enum(['easy', 'hard']).default('hard'), white_ms: z.number().nonnegative(), black_ms: z.number().nonnegative(),
  turn_at: z.string(), created_at: z.string(), prize_id: z.string().uuid().nullable(),
});
export type RobotMatch = z.infer<typeof robotMatchSchema>;
export type RobotTransition = { state: DraughtsState; whiteMs: number; blackMs: number };

/** Only called with a persisted server position, never a client-submitted board or winner. */
export function robotPlayerMove(match: RobotMatch, from: number, to: number, now: number,
  search = searchDraughtsBot): RobotTransition {
  if (match.status !== 'playing' || match.state.winner || match.state.turn !== 'white') throw new Error('Match unavailable');
  const whiteMs = Math.max(0, match.white_ms - Math.max(0, now - Date.parse(match.turn_at)));
  if (whiteMs === 0) return { state: { ...match.state, winner: 'black' }, whiteMs, blackMs: match.black_ms };
  let state = applyDraughtsMove(match.state, from, to);
  let blackMs = match.black_ms;
  if (!state.winner && state.turn === 'black') {
    const started = performance.now();
    const result = search(state, DRAUGHTS_LEVELS[match.level]);
    if (!result.moves.length) throw new Error('Robot unavailable');
    state = applyBotTurn(state, result.moves);
    if (!state.winner && state.turn !== 'white') throw new Error('Incomplete robot turn');
    blackMs = Math.max(0, blackMs - (performance.now() - started));
    // An engine failure or exhausted robot clock must never manufacture a prize.
    if (!state.winner && blackMs === 0) state = { ...state, winner: 'draw' };
  }
  return { state, whiteMs, blackMs };
}

export function robotClockExpired(match: RobotMatch, now: number): RobotTransition | null {
  if (match.status !== 'playing' || match.state.winner || now - Date.parse(match.turn_at) < match.white_ms) return null;
  return { state: { ...match.state, winner: 'black' }, whiteMs: 0, blackMs: match.black_ms };
}

export function robotRewardEligible(winner: DraughtsState['winner'], eligibleAtStart: boolean,
  realNow: boolean, verified: boolean): boolean {
  return winner === 'white' && eligibleAtStart && realNow && verified;
}