import { applyDraughtsMove, legalDraughtsMoves, type Checker, type DraughtsState } from './draughts-rules';

/** Pause between the visible steps of one robot capture chain. */
export const ROBOT_STEP_MS = 620;
const square = (p: { x: number; y: number }) => p.y * 8 + p.x;
const signature = (s: DraughtsState) => `${s.turn}:${s.winner ?? ''}:${s.pieces.map(p => `${square(p)}${p.side[0]}${p.king ? 'K' : ''}`).sort().join(',')}`;

/** Human-like hesitation: quick on a forced reply, longer when there is a real choice. */
export function robotThinkMs(options: number, capture: boolean, random: () => number = Math.random): number {
  const [min, span] = options <= 1 ? [500, 350] : capture ? [700, 500] : [1000, 900];
  return Math.round(min + random() * span);
}

/**
 * Display only: the visible steps of one side's turn that lead from `from` to the confirmed `target`.
 * Returns null when no legal sequence explains the target, so callers fall back to showing the target directly.
 */
export function draughtsReplaySteps(from: DraughtsState, target: DraughtsState, budget = 600): DraughtsState[] | null {
  const wanted = signature(target);
  if (signature(from) === wanted) return [];
  if (from.winner) return null;
  const side = from.turn;
  let visited = 0;
  const explore = (current: DraughtsState, path: DraughtsState[]): DraughtsState[] | null => {
    for (const move of legalDraughtsMoves(current)) {
      if (++visited > budget) return null;
      const next = applyDraughtsMove(current, move.from, move.to);
      const steps = [...path, next];
      if (next.winner || next.turn !== side) { if (signature(next) === wanted) return steps; }
      else { const found = explore(next, steps); if (found) return found; }
    }
    return null;
  };
  return explore(from, []);
}

export type DraughtsTransition = { from: number; to: number; removed: Checker[] };
/** One moved piece plus the pieces that left the board; anything else (new game, resync) is not animated. */
export function draughtsTransition(previous: DraughtsState | undefined, next: DraughtsState | undefined): DraughtsTransition | null {
  if (!previous || !next || previous === next) return null;
  const before = new Map(previous.pieces.map(p => [square(p), p])), after = new Map(next.pieces.map(p => [square(p), p]));
  const appeared = next.pieces.filter(p => before.get(square(p))?.side !== p.side);
  const vanished = previous.pieces.filter(p => after.get(square(p))?.side !== p.side);
  const piece = appeared[0];
  if (!piece || appeared.length !== 1) return null;
  const origins = vanished.filter(p => p.side === piece.side);
  const origin = origins[0];
  if (!origin || origins.length !== 1) return null;
  return { from: square(origin), to: square(piece), removed: vanished.filter(p => p !== origin) };
}
