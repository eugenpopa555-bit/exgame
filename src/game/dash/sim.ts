/**
 * EX PENGUIN DASH rules. Pure and deterministic: the browser plays this simulation and the
 * server replays the same seed and inputs to compute the score itself.
 * Only +, -, *, comparisons, Math.floor/imul are used so both sides agree exactly.
 */
export const DASH_GOAL = 15_000;
export const DASH_PRIZE = 210;
export const DASH_HZ = 60;
export const DASH_MAX_TICKS = 108_000;
export const DASH_MAX_EVENTS = 30_000;

export const DASH = {
  lanes: 3, lives: 3,
  startSpeed: 4.8, topSpeed: 10.6,
  /** Ticks in the air after a jump, and ticks of protection after a crash. */
  jumpTicks: 34, safeTicks: 70,
  /** Half depth of an obstacle and of a pick-up along the slope. */
  block: 22, reach: 30,
  /** Slope length for one point, before the diamonds collected on the way. */
  unitsPerPoint: 15, gemPoints: 5, heartPoints: 50,
  view: 2400,
} as const;

/** 0 snowman (go around), 1 ice log across every lane (jump), 2 diamond, 3 heart, 4 ice spikes (go around). */
export type DashKind = 0 | 1 | 2 | 3 | 4;
export type DashItem = { id: number; z: number; lane: number; kind: DashKind; gone: boolean };
export type DashState = {
  extreme: boolean;
  rng: number; tick: number; ids: number;
  lane: number; air: number; dist: number; speed: number; lives: number; safe: number;
  gems: number; bonus: number; score: number; nextZ: number; path: number; lastLog: boolean;
  items: DashItem[]; dead: boolean; won: boolean;
  /** What happened in the tick that just ran, for sound and effects: 1 diamond, 2 heart, 3 jump, 4 crash, 5 lane change. */
  hit: 0 | 1 | 2 | 3 | 4 | 5;
};
/** [tick the input applies to, 1 = one lane left / 2 = one lane right / 3 = jump] */
export type DashEvent = [number, 1 | 2 | 3];

function rand(s: DashState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * 0 at the start, 1 from 55% of the way to the goal on. Diamonds end a run at about four fifths of the
 * track, so the last third is played at full speed and with the tightest rows.
 */
function level(z: number) { const d = z / (DASH_GOAL * DASH.unitsPerPoint * 0.55); return d > 1 ? 1 : d < 0 ? 0 : d; }

function addRow(s: DashState) {
  const z = s.nextZ, d = s.extreme ? Math.min(1, 0.6 + level(z)) : level(z);
  const gap = s.extreme ? 235 + rand(s) * 35 : 305 - 55 * d + rand(s) * 60;
  const r = rand(s);
  if (z > 2000 && !s.lastLog && r < 0.1 + 0.1 * d) {
    s.items.push({ id: ++s.ids, z, lane: -1, kind: 1, gone: false });
    s.lastLog = true;
  } else {
    s.lastLog = false;
    // One lane always stays free, and it moves at most one lane between rows: there is always a way through.
    const turn = rand(s);
    let path = s.path + (turn < 0.34 ? -1 : turn < 0.67 ? 0 : 1);
    if (path < 0) path = 1; else if (path > 2) path = 1;
    const both = rand(s) < (s.extreme ? 0.94 : 0.3 + 0.55 * d), pick = rand(s) < 0.5, kind: DashKind = rand(s) < 0.6 ? 0 : 4;
    let first = true;
    for (let lane = 0; lane < DASH.lanes; lane++) {
      if (lane === path) continue;
      if (both || pick === first) s.items.push({ id: ++s.ids, z, lane, kind, gone: false });
      first = false;
    }
    const gift = rand(s);
    if (gift < (s.extreme ? 0.001 : 0.008)) s.items.push({ id: ++s.ids, z, lane: path, kind: 3, gone: false });
    else if (gift < 0.62) s.items.push({ id: ++s.ids, z, lane: path, kind: 2, gone: false });
    s.path = path;
  }
  // Diamonds between rows mark the free way.
  if (rand(s) < 0.5) s.items.push({ id: ++s.ids, z: z + gap * 0.5, lane: s.path, kind: 2, gone: false });
  s.nextZ = z + gap;
}

export function createDash(seed: number, rulesVersion = 0): DashState {
  const s: DashState = {
    extreme: rulesVersion === 2, rng: seed | 0, tick: 0, ids: 0, lane: 1, air: 0, dist: 0, speed: DASH.startSpeed, lives: rulesVersion === 2 ? 2 : DASH.lives, safe: 0,
    gems: 0, bonus: 0, score: 0, nextZ: 900, path: 1, lastLog: false, items: [], dead: false, won: false, hit: 0,
  };
  while (s.nextZ < DASH.view) addRow(s);
  return s;
}

/** Advances one 1/60 s step. `move` shifts one lane left (-1) or right (1), `jump` asks for a jump. */
export function stepDash(s: DashState, move: -1 | 0 | 1, jump: boolean) {
  if (s.dead || s.won) return;
  s.tick += 1; s.hit = 0;
  if (move !== 0) {
    const lane = s.lane + move;
    if (lane >= 0 && lane < DASH.lanes) { s.lane = lane; s.hit = 5; }
  }
  if (s.air > 0) s.air -= 1;
  else if (jump) { s.air = s.extreme ? 24 : DASH.jumpTicks; s.hit = 3; }
  if (s.safe > 0) s.safe -= 1;
  s.speed = s.extreme ? 8 + 4 * Math.min(1, level(s.dist) * 2) : DASH.startSpeed + (DASH.topSpeed - DASH.startSpeed) * level(s.dist);
  const before = s.dist;
  s.dist += s.speed;
  for (const it of s.items) {
    if (it.gone) continue;
    const pick = it.kind === 2 || it.kind === 3, half = pick ? DASH.reach : DASH.block;
    if (it.z - half > s.dist) break;
    if (it.z + half < before) continue;
    if (it.lane >= 0 && it.lane !== s.lane) continue;
    if (it.kind === 2) { it.gone = true; s.gems += 1; s.bonus += DASH.gemPoints; s.hit = 1; }
    else if (it.kind === 3) { it.gone = true; if (s.lives < (s.extreme ? 2 : DASH.lives)) s.lives += 1; else s.bonus += DASH.heartPoints; s.hit = 2; }
    else if (s.safe === 0 && !(it.kind === 1 && s.air > 0)) {
      it.gone = true; s.lives -= 1; s.safe = s.extreme ? 25 : DASH.safeTicks; s.hit = 4;
      if (s.lives <= 0) { s.dead = true; break; }
    }
  }
  while (s.nextZ < s.dist + DASH.view) addRow(s);
  while (s.items[0] && s.items[0].z < s.dist - 200) s.items.shift();
  s.score = Math.floor(s.dist / DASH.unitsPerPoint) + s.bonus;
  if (!s.dead && s.score >= DASH_GOAL) { s.score = DASH_GOAL; s.won = true; }
}

export function validDashEvents(events: unknown): events is DashEvent[] {
  if (!Array.isArray(events) || events.length > DASH_MAX_EVENTS) return false;
  let last = 0;
  for (const e of events) {
    if (!Array.isArray(e) || e.length !== 2) return false;
    const [t, k] = e as unknown[];
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t < last || t > DASH_MAX_TICKS || (k !== 1 && k !== 2 && k !== 3)) return false;
    last = t;
  }
  return true;
}

/** Re-runs a whole attempt from its seed and inputs; stops at the last crash, the goal or the reported end. */
export function replayDash(seed: number, events: DashEvent[], ticks: number, rulesVersion = 0): DashState {
  const s = createDash(seed, rulesVersion);
  const limit = Math.max(0, Math.min(Math.floor(ticks), DASH_MAX_TICKS));
  let i = 0;
  while (!s.dead && !s.won && s.tick < limit) {
    const t = s.tick + 1;
    let move: -1 | 0 | 1 = 0, jump = false;
    for (let e = events[i]; e && e[0] <= t; e = events[++i]) {
      if (e[0] !== t) continue;
      if (e[1] === 3) jump = true; else move = e[1] === 1 ? -1 : 1;
    }
    stepDash(s, move, jump);
  }
  return s;
}

export function dashScoreText(score: number) { return String(Math.max(0, Math.floor(score))).padStart(5, '0'); }
