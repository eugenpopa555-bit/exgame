/**
 * EX PUZZLE rules. Pure and deterministic: the browser plays these rules and the server
 * replays the same seed and moves to compute the score itself.
 * Only +, -, *, /, comparisons and Math.floor/imul are used so both sides agree exactly.
 */
export const PUZZLE_GOAL = 10_000;
export const PUZZLE_PRIZE = 110;
export const PUZZLE_POINTS = 1000;
/** The whole run, all pictures together, has this much real time. */
export const PUZZLE_TIME_MS = 15 * 60 * 1000;
export const PUZZLE_MAX_EVENTS = 8000;
/** Columns, rows and the percentage of pieces dealt upside down for each picture. */
export const PUZZLE_LEVELS = [
  { cols: 3, rows: 4, flip: 0 }, { cols: 3, rows: 4, flip: 34 }, { cols: 4, rows: 5, flip: 0 }, { cols: 4, rows: 5, flip: 30 }, { cols: 4, rows: 6, flip: 30 },
  { cols: 5, rows: 6, flip: 0 }, { cols: 5, rows: 6, flip: 30 }, { cols: 5, rows: 7, flip: 30 }, { cols: 6, rows: 7, flip: 30 }, { cols: 6, rows: 8, flip: 35 },
] as const;
export const PUZZLE_MAX_SLOTS = 48;

export type PuzzleState = {
  rng: number; level: number; cols: number; rows: number; canFlip: boolean;
  /** piece[slot] is the piece lying in that slot; flip[slot] tells whether it lies upside down. */
  piece: number[]; flip: boolean[];
  moves: number; score: number; won: boolean;
  /** What the last move did: 0 nothing, 1 moved, 2 a piece locked into place, 3 the picture is complete. */
  hit: 0 | 1 | 2 | 3;
};
/** [slot, slot]: two different slots swap their pieces, the same slot twice turns its piece around. */
export type PuzzleEvent = [number, number];

function rand(s: PuzzleState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const puzzleSolved = (s: PuzzleState, slot: number) => s.piece[slot] === slot && s.flip[slot] === false;
export function puzzlePlaced(s: PuzzleState) { let n = 0; for (let i = 0; i < s.piece.length; i++) if (puzzleSolved(s, i)) n++; return n; }

function swap(s: PuzzleState, a: number, b: number) {
  const p = s.piece[a] ?? 0, f = s.flip[a] ?? false;
  s.piece[a] = s.piece[b] ?? 0; s.flip[a] = s.flip[b] ?? false;
  s.piece[b] = p; s.flip[b] = f;
}

function deal(s: PuzzleState) {
  const lvl = PUZZLE_LEVELS[s.level];
  if (!lvl) return;
  const n = lvl.cols * lvl.rows;
  s.cols = lvl.cols; s.rows = lvl.rows; s.canFlip = lvl.flip > 0;
  s.piece = []; s.flip = [];
  for (let i = 0; i < n; i++) { s.piece.push(i); s.flip.push(false); }
  for (let i = n - 1; i > 0; i--) swap(s, i, Math.floor(rand(s) * (i + 1)));
  for (let i = 0; i < n; i++) s.flip[i] = lvl.flip > 0 && Math.floor(rand(s) * 100) < lvl.flip;
  // No piece starts in its place: a piece that would is exchanged with its neighbour.
  for (let i = 0; i < n; i++) if (puzzleSolved(s, i)) swap(s, i, (i + 1) % n);
}

export function createPuzzle(seed: number): PuzzleState {
  const s: PuzzleState = { rng: seed | 0, level: 0, cols: 0, rows: 0, canFlip: false, piece: [], flip: [], moves: 0, score: 0, won: false, hit: 0 };
  deal(s);
  return s;
}

/** Applies one move. Moves on locked pieces, outside the board or after the end do nothing. */
export function movePuzzle(s: PuzzleState, a: number, b: number) {
  s.hit = 0;
  const n = s.piece.length;
  if (s.won || !(a >= 0 && a < n && b >= 0 && b < n) || puzzleSolved(s, a) || puzzleSolved(s, b)) return;
  if (a === b) { if (!s.canFlip) return; s.flip[a] = !s.flip[a]; }
  else swap(s, a, b);
  s.moves++;
  s.hit = puzzleSolved(s, a) || puzzleSolved(s, b) ? 2 : 1;
  if (puzzlePlaced(s) < n) return;
  s.hit = 3; s.score += PUZZLE_POINTS; s.level++;
  if (s.level >= PUZZLE_LEVELS.length) s.won = true; else deal(s);
}

export function validPuzzleEvents(value: unknown): value is PuzzleEvent[] {
  if (!Array.isArray(value) || value.length > PUZZLE_MAX_EVENTS) return false;
  for (const e of value) {
    if (!Array.isArray(e) || e.length !== 2) return false;
    for (const v of e) if (!Number.isInteger(v) || v < 0 || v >= PUZZLE_MAX_SLOTS) return false;
  }
  return true;
}

export function replayPuzzle(seed: number, events: PuzzleEvent[]): PuzzleState {
  const s = createPuzzle(seed);
  for (const [a, b] of events) movePuzzle(s, a, b);
  s.hit = 0;
  return s;
}

export function puzzleClock(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(t / 60), sec = t % 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}
