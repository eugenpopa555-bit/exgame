import { applyDraughtsMove, legalDraughtsMoves, type CheckerMove, type DraughtsState } from './draughts-rules';

export type BotResult = { moves: CheckerMove[]; depth: number; nodes: number };
export type DraughtsLevel = 'easy' | 'hard';
export type BotOptions = { timeMs?: number; maxDepth?: number; maxNodes?: number; margin?: number; random?: () => number };
/** Easy looks a few moves ahead and varies between near-equal moves; it still never skips a capture or hangs a piece it can see. */
export const DRAUGHTS_LEVELS: Record<DraughtsLevel, BotOptions> = { easy: { maxDepth: 3, maxNodes: 6_000, margin: 24 }, hard: {} };
export const parseDraughtsLevel = (value: unknown): DraughtsLevel => value === 'easy' ? 'easy' : 'hard';
type Turn = { moves: CheckerMove[]; state: DraughtsState };
const WIN = 1_000_000;
const INTERRUPTED = Symbol('search budget');

/** Uses the same Russian-rules adapter as human matches, including full capture chains. */
export function searchDraughtsBot(state: DraughtsState, options: BotOptions = {}): BotResult {
  if (state.winner) return { moves: [], depth: 0, nodes: 0 };
  const side = state.turn;
  const deadline = performance.now() + (options.timeMs ?? 1400);
  const maxNodes = options.maxNodes ?? 24_000;
  let nodes = 0;
  const check = () => {
    if (++nodes > maxNodes || performance.now() >= deadline) throw INTERRUPTED;
  };
  const evaluate = (s: DraughtsState) => {
    if (s.winner) return s.winner === 'draw' ? 0 : s.winner === side ? WIN : -WIN;
    return s.pieces.reduce((score, p) => {
      if (s.captured.includes(p.y * 8 + p.x)) return score;
      const advance = p.side === 'white' ? p.y : 7 - p.y;
      const centre = 7 - Math.abs(3.5 - p.x) - Math.abs(3.5 - p.y);
      const guard = advance === 0 ? 12 : 0;
      const value = p.king ? 310 + centre * 4 : 100 + advance * 5 + centre * 3 + guard;
      return score + (p.side === side ? value : -value);
    }, 0);
  };
  const turns = (s: DraughtsState): Turn[] => {
    const result: Turn[] = [];
    const extend = (current: DraughtsState, path: CheckerMove[]) => {
      check();
      const legal = legalDraughtsMoves(current);
      for (const move of legal) {
        const next = applyDraughtsMove(current, move.from, move.to);
        const moves = [...path, move];
        if (!next.winner && next.turn === s.turn) extend(next, moves);
        else result.push({ moves, state: next });
      }
    };
    extend(s, []);
    return result.sort((a, b) => s.turn === side ? evaluate(b.state) - evaluate(a.state) : evaluate(a.state) - evaluate(b.state));
  };
  const visit = (s: DraughtsState, depth: number, alpha: number, beta: number, extension: number, ply: number): number => {
    check();
    if (s.winner) {
      const value = evaluate(s);
      return value > 0 ? value - ply : value < 0 ? value + ply : 0;
    }
    // Resolve compulsory captures beyond the horizon, instead of valuing a hanging piece as safe.
    if (depth <= 0 && (extension <= 0 || !legalDraughtsMoves(s).some(m => m.capture !== null))) return evaluate(s);
    const children = turns(s);
    if (!children.length) return s.turn === side ? -WIN + ply : WIN - ply;
    let best = s.turn === side ? -Infinity : Infinity;
    for (const child of children) {
      const score = visit(child.state, depth - 1, alpha, beta, depth <= 0 ? extension - 1 : extension, ply + 1);
      if (s.turn === side) { best = Math.max(best, score); alpha = Math.max(alpha, best); }
      else { best = Math.min(best, score); beta = Math.min(beta, best); }
      if (alpha >= beta) break;
    }
    return best;
  };
  // A legal first move always exists as fallback, even on a slow phone or interrupted iteration.
  const first = legalDraughtsMoves(state)[0];
  if (!first) return { moves: [], depth: 0, nodes };
  let best: CheckerMove[] = [first], completedDepth = 0;
  let ranked: { turn: Turn; score: number }[] = [];
  try {
    let roots = turns(state);
    for (let depth = 1; depth <= (options.maxDepth ?? 9); depth++) {
      const scores: { turn: Turn; score: number }[] = [];
      let alpha = -Infinity;
      for (const turn of roots) {
        const score = visit(turn.state, depth - 1, alpha, Infinity, 10, 1);
        scores.push({ turn, score });
        alpha = Math.max(alpha, score);
      }
      scores.sort((a, b) => b.score - a.score);
      const chosen = scores[0];
      if (!chosen) break;
      best = chosen.turn.moves; completedDepth = depth; ranked = scores;
      roots = scores.map(s => s.turn);
      if (chosen.score >= WIN - 100) break;
    }
  } catch (error) { if (error !== INTERRUPTED) throw error; }
  const top = ranked[0], margin = options.margin ?? 0;
  if (top && margin > 0 && top.score < WIN - 100) {
    // Only moves the finished search rates almost as good as the best one are eligible.
    const close = ranked.filter(r => r.score >= top.score - margin);
    const pick = close[Math.min(close.length - 1, Math.floor((options.random ?? Math.random)() * close.length))];
    if (pick) best = pick.turn.moves;
  }
  return { moves: best, depth: completedDepth, nodes };
}

export function applyBotTurn(state: DraughtsState, moves: CheckerMove[]): DraughtsState {
  const side = state.turn;
  let next = state;
  for (const move of moves) {
    if (next.winner || next.turn !== side) break;
    next = applyDraughtsMove(next, move.from, move.to);
  }
  return next;
}