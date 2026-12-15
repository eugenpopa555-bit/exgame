/**
 * EX PUZZLE rules. Pure and deterministic: the browser plays these rules and the server
 * replays the same seed and moves to compute the score itself.
 * Only +, -, *, /, comparisons and Math.floor/imul are used so both sides agree exactly.
 */
export const PUZZLE_GOAL = 10_000;
export const PUZZLE_PRIZE = 110;
export const PUZZLE_POINTS = 1000;
export const PUZZLE_MAX_EVENTS = 8000;
/** Columns, rows, the percentage of pieces dealt upside down and the seconds allowed for each picture. */
export const PUZZLE_LEVELS = [
  { cols: 3, rows: 3, flip: 0, time: 45 }, { cols: 3, rows: 3, flip: 34, time: 60 }, { cols: 3, rows: 4, flip: 0, time: 75 }, { cols: 3, rows: 4, flip: 30, time: 90 }, { cols: 4, rows: 4, flip: 0, time: 120 },
  { cols: 4, rows: 4, flip: 30, time: 135 }, { cols: 4, rows: 5, flip: 0, time: 165 }, { cols: 4, rows: 5, flip: 30, time: 180 }, { cols: 5, rows: 5, flip: 30, time: 240 }, { cols: 5, rows: 6, flip: 30, time: 300 },
] as const;
/** The newest rules, written by the server on every new attempt. Older attempts keep the rules they started with. */
export const PUZZLE_RULES = 3;
/** Rules 3: the owner asked for a harder game after too many wins. Larger boards (12 to 48 pieces), upside-down pieces from the first picture and less time for each move. */
export const PUZZLE_LEVELS_HARD = [
  { cols: 3, rows: 4, flip: 40, time: 38 }, { cols: 4, rows: 4, flip: 50, time: 62 }, { cols: 4, rows: 5, flip: 55, time: 86 }, { cols: 4, rows: 5, flip: 60, time: 90 }, { cols: 5, rows: 5, flip: 60, time: 122 },
  { cols: 5, rows: 6, flip: 60, time: 158 }, { cols: 5, rows: 6, flip: 65, time: 162 }, { cols: 5, rows: 7, flip: 65, time: 200 }, { cols: 6, rows: 7, flip: 70, time: 262 }, { cols: 6, rows: 8, flip: 70, time: 320 },
] as const;
type Rules = boolean | number;
const rulesOf = (rules: Rules) => (rules === true ? 2 : rules === false ? 0 : rules);
export const puzzleLevels = (rules: Rules): readonly { cols: number; rows: number; flip: number; time: number }[] => (rulesOf(rules) >= 3 ? PUZZLE_LEVELS_HARD : PUZZLE_LEVELS);
/** Time for one picture; the clock of a picture starts when it is dealt and unused time is not carried over. */
export const puzzleTimeMs = (level: number, rules: Rules = false) => {
  const v = rulesOf(rules), time = puzzleLevels(v)[level]?.time ?? 0;
  return (v === 2 ? Math.floor(time * 0.7) : time) * 1000;
};
/** Server ceiling is versioned too; completed reports remain idempotent. */
export function puzzleAttemptWithinTime(rulesVersion: number, startedAt: number, finished: boolean, now: number) {
  if (rulesVersion < 2 || finished) return true;
  const deadline = PUZZLE_LEVELS.reduce((sum, _, i) => sum + puzzleTimeMs(i, rulesVersion), 0) + 30_000;
  return Number.isFinite(startedAt) && now - startedAt <= deadline;
}
/** All picture clocks together: the server allows the whole run this much real time (plus a short grace). */
export const PUZZLE_TOTAL_MS = PUZZLE_LEVELS.reduce((sum, l) => sum + l.time, 0) * 1000;
export const PUZZLE_MAX_SLOTS = 48;

export type PuzzleState = {
  /** The rules this attempt started with: 0 original, 2 extreme, 3 hard boards. */
  version: number; extreme: boolean;
  rng: number; level: number; cols: number; rows: number; canFlip: boolean;
  /** piece[slot] is the piece lying in that slot; flip[slot] tells whether it lies upside down. */
  piece: number[]; flip: boolean[];
  moves: number; score: number; won: boolean;
  /** What the last move did: 0 nothing, 1 moved, 2 a piece reached its place, 3 the picture is complete. */
  hit: 0 | 1 | 2 | 3;
};
/** [slot, slot]: two slots that touch (left, right, above, below) swap their pieces, the same slot twice turns its piece around. */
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
  const lvl = puzzleLevels(s.version)[s.level];
  if (!lvl) return;
  const n = lvl.cols * lvl.rows;
  s.cols = lvl.cols; s.rows = lvl.rows; s.canFlip = lvl.flip > 0;
  s.piece = []; s.flip = [];
  for (let i = 0; i < n; i++) { s.piece.push(i); s.flip.push(false); }
  for (let i = n - 1; i > 0; i--) swap(s, i, Math.floor(rand(s) * (i + 1)));
  for (let i = 0; i < n; i++) s.flip[i] = lvl.flip > 0 && Math.floor(rand(s) * 100) < (s.version === 2 ? 60 : lvl.flip);
  // No piece starts in its place: a piece that would is exchanged with its neighbour.
  for (let i = 0; i < n; i++) if (puzzleSolved(s, i)) swap(s, i, (i + 1) % n);
}

export function createPuzzle(seed: number, rulesVersion = 0): PuzzleState {
  const s: PuzzleState = { version: rulesVersion, extreme: rulesVersion >= 2, rng: seed | 0, level: 0, cols: 0, rows: 0, canFlip: false, piece: [], flip: [], moves: 0, score: 0, won: false, hit: 0 };
  deal(s);
  return s;
}

/** True when two slots touch by a side. */
export function puzzleNeighbours(s: PuzzleState, a: number, b: number) {
  const d = a > b ? a - b : b - a;
  return d === s.cols || (d === 1 && Math.floor(a / s.cols) === Math.floor(b / s.cols));
}
/** The slot next to this one in a direction (0 up, 1 right, 2 down, 3 left), or -1 at the edge. */
export function puzzleNext(s: PuzzleState, slot: number, dir: 0 | 1 | 2 | 3) {
  const c = slot % s.cols, r = Math.floor(slot / s.cols);
  if (dir === 0) return r > 0 ? slot - s.cols : -1;
  if (dir === 2) return r < s.rows - 1 ? slot + s.cols : -1;
  if (dir === 1) return c < s.cols - 1 ? slot + 1 : -1;
  return c > 0 ? slot - 1 : -1;
}

/** Applies one move. A piece moves only into a slot that touches its own; anything else, or a move after the end, does nothing. */
export function movePuzzle(s: PuzzleState, a: number, b: number) {
  s.hit = 0;
  const n = s.piece.length;
  if (s.won || !(a >= 0 && a < n && b >= 0 && b < n)) return;
  if (a === b) { if (!s.canFlip) return; s.flip[a] = !s.flip[a]; }
  else if (puzzleNeighbours(s, a, b)) swap(s, a, b);
  else return;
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

export function replayPuzzle(seed: number, events: PuzzleEvent[], rulesVersion = 0): PuzzleState {
  const s = createPuzzle(seed, rulesVersion);
  for (const [a, b] of events) movePuzzle(s, a, b);
  s.hit = 0;
  return s;
}

export function puzzleClock(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(t / 60), sec = t % 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}
