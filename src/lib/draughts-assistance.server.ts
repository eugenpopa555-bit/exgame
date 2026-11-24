import { searchDraughtsBot } from './draughts-bot';
import { legalDraughtsMoves, type CheckerMove, type DraughtsState } from './draughts-rules';

type Access = { hasSuperadmin: () => Promise<boolean>; canPlay: () => Promise<boolean> };
export type PracticeHintResult = { ok: true; move: CheckerMove | null } | { ok: false; error: 'forbidden' | 'wrong_code' | 'unavailable' };

/** Code is a convenience lock, never a role credential. Called only behind validated auth. */
export async function adminPracticeHint(input: { code: string; state: DraughtsState }, access: Access): Promise<PracticeHintResult> {
  if (!await access.hasSuperadmin()) return { ok: false, error: 'forbidden' };
  if (input.code !== '55') return { ok: false, error: 'wrong_code' };
  if (!await access.canPlay()) return { ok: false, error: 'unavailable' };
  const state = input.state;
  // This function receives only local practice positions, never an online room ID.
  if (state.winner || state.turn !== 'white') return { ok: true, move: null };
  const cells = state.pieces.map(p => p.y * 8 + p.x);
  if (new Set(cells).size !== cells.length || state.pieces.some(p => (p.x + p.y) % 2 === 0)) return { ok: false, error: 'unavailable' };
  const result = searchDraughtsBot(state, { timeMs: 900, maxNodes: 18000, maxDepth: 10 });
  const move = result.moves[0];
  return { ok: true, move: move && legalDraughtsMoves(state).some(m => m.from === move.from && m.to === move.to) ? move : null };
}