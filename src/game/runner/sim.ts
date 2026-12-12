/**
 * EX RUNNER rules. Pure and deterministic: the browser plays this simulation and the
 * server replays the same seed and taps to compute the score itself.
 * Only +, -, *, comparisons, Math.floor/round/imul are used so both sides agree exactly.
 */
export const RUNNER_GOAL = 10_000;
export const RUNNER_PRIZE = 110;
export const RUNNER_HZ = 60;
export const RUNNER_MAX_TICKS = 60_000;
export const RUNNER_MAX_EVENTS = 30_000;

export const RUNNER = {
  view: 520, spawnX: 560, playerX: 30, playerW: 40, playerH: 44,
  startSpeed: 5, maxSpeed: 12, accel: 0.001,
  gravity: 0.6, jump: 10, drop: 5, minJump: 30, buffer: 7,
  scoreK: 0.025, firstGap: 620,
} as const;

/** kind 0 = small crystals, 1 = tall crystals, 2 = flyer. `y` is the bottom edge above the ground. */
export type RunnerObstacle = { x: number; w: number; h: number; y: number; kind: 0 | 1 | 2; n: number };
export type RunnerState = {
  extreme: boolean;
  rng: number; tick: number; speed: number; distance: number; score: number;
  y: number; vy: number; air: boolean; held: boolean; buffer: number;
  gap: number; obstacles: RunnerObstacle[]; dead: boolean; won: boolean;
  /** What happened in the tick that just ran (take-off / touchdown), also used for sound and dust. */
  jumped: boolean; landed: boolean;
};
/** [tick the input applies to, 1 = press / 0 = release] */
export type RunnerEvent = [number, 0 | 1];

function rand(s: RunnerState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createRunner(seed: number, rulesVersion = 0): RunnerState {
  return {
    extreme: rulesVersion === 2, rng: seed | 0, tick: 0, speed: rulesVersion === 2 ? 7 : RUNNER.startSpeed, distance: 0, score: 0,
    y: 0, vy: 0, air: false, held: false, buffer: 0,
    gap: RUNNER.firstGap, obstacles: [], dead: false, won: false, jumped: false, landed: false,
  };
}

const FLY_ALTITUDES = [4, 28, 62] as const;

function spawn(s: RunnerState) {
  const r = rand(s);
  let o: RunnerObstacle;
  if (s.speed >= 8.5 && r < (s.extreme ? 0.4 : 0.22)) {
    const alt = FLY_ALTITUDES[Math.floor(rand(s) * 3)] ?? 4;
    o = { x: RUNNER.spawnX, w: 42, h: 26, y: alt, kind: 2, n: 1 };
  } else {
    const tall = r > 0.62;
    const n = s.speed >= (tall ? 8 : 6) ? 1 + Math.floor(rand(s) * 3) : 1;
    o = tall ? { x: RUNNER.spawnX, w: 25 * n, h: 48, y: 0, kind: 1, n } : { x: RUNNER.spawnX, w: 17 * n, h: 35, y: 0, kind: 0, n };
  }
  s.obstacles.push(o);
  const minGap = s.extreme ? Math.max(320, Math.round(s.speed * 37)) : Math.round(o.w * s.speed + (o.kind === 2 ? 170 : 150));
  s.gap = o.w + minGap + Math.floor(rand(s) * (minGap * (s.extreme ? 0.2 : 0.5) + 1));
}

function takeOff(s: RunnerState) { s.air = true; s.vy = RUNNER.jump; s.buffer = 0; s.jumped = true; }

/** Advances one 1/60 s step. */
export function stepRunner(s: RunnerState, press: boolean, release: boolean) {
  if (s.dead || s.won) return;
  s.tick += 1; s.jumped = false; s.landed = false;
  if (press) { s.held = true; if (s.air) s.buffer = RUNNER.buffer; else takeOff(s); }
  if (release) s.held = false;
  if (s.air && !s.jumped) {
    s.y += s.vy; s.vy -= RUNNER.gravity;
    // Letting go early makes a short hop, like the original.
    if (!s.held && s.vy > RUNNER.drop && s.y >= RUNNER.minJump) s.vy = RUNNER.drop;
    if (s.y <= 0) {
      s.y = 0; s.vy = 0; s.air = false; s.landed = true;
      if (s.buffer > 0) takeOff(s);
    }
  }
  if (s.buffer > 0) s.buffer -= 1;
  const maxSpeed = s.extreme ? 14 : RUNNER.maxSpeed;
  if (s.speed < maxSpeed) s.speed = Math.min(maxSpeed, s.speed + (s.extreme ? 0.002 : RUNNER.accel));
  s.distance += s.speed;
  const left = RUNNER.playerX + 8, right = RUNNER.playerX + RUNNER.playerW - 8;
  const bottom = s.y + 2, top = s.y + RUNNER.playerH - 6;
  for (const o of s.obstacles) {
    o.x -= s.speed;
    if (o.x + 3 < right && o.x + o.w - 3 > left && o.y + (o.kind === 2 ? 3 : 0) < top && o.y + o.h - 3 > bottom) s.dead = true;
  }
  while (s.obstacles[0] && s.obstacles[0].x + s.obstacles[0].w < -30) s.obstacles.shift();
  s.gap -= s.speed;
  if (s.gap <= 0) spawn(s);
  s.score = Math.floor(s.distance * RUNNER.scoreK);
  if (!s.dead && s.score >= RUNNER_GOAL) { s.score = RUNNER_GOAL; s.won = true; }
}

export function validRunnerEvents(events: unknown): events is RunnerEvent[] {
  if (!Array.isArray(events) || events.length > RUNNER_MAX_EVENTS) return false;
  let last = 0;
  for (const e of events) {
    if (!Array.isArray(e) || e.length !== 2) return false;
    const [t, k] = e as unknown[];
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t < last || t > RUNNER_MAX_TICKS || (k !== 0 && k !== 1)) return false;
    last = t;
  }
  return true;
}

/** Re-runs a whole attempt from its seed and taps; stops at the crash, the goal or the reported end. */
export function replayRunner(seed: number, events: RunnerEvent[], ticks: number, rulesVersion = 0): RunnerState {
  const s = createRunner(seed, rulesVersion);
  const limit = Math.max(0, Math.min(Math.floor(ticks), RUNNER_MAX_TICKS));
  let i = 0;
  while (!s.dead && !s.won && s.tick < limit) {
    const t = s.tick + 1;
    let press = false, release = false;
    for (let e = events[i]; e && e[0] <= t; e = events[++i]) {
      if (e[0] === t) { if (e[1] === 1) press = true; else release = true; }
    }
    stepRunner(s, press, release);
  }
  return s;
}

export function runnerScoreText(score: number) { return String(Math.max(0, Math.floor(score))).padStart(5, '0'); }
