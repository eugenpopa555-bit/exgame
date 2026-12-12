/**
 * EX FLAME JUMP rules. Pure and deterministic: the browser plays this simulation and the
 * server replays the same seed and inputs to compute the score itself.
 * Only +, -, *, comparisons, Math.floor/imul are used so both sides agree exactly.
 */
export const JUMP_GOAL = 20_000;
export const JUMP_PRIZE = 310;
export const JUMP_HZ = 60;
export const JUMP_MAX_TICKS = 108_000;
export const JUMP_MAX_EVENTS = 40_000;

export const JUMP = {
  width: 360, half: 15, lookAhead: 260, fallLine: 70,
  gravity: 0.32, bounce: 11.2, spring: 17.5, second: 9.6, stomp: 12.5,
  runSpeed: 5.6, runAccel: 0.7, drag: 0.84,
  /** Height in world units for one point: 20,000 points = 96,000 units of climbing. */
  unitsPerPoint: 4.8,
} as const;

/** 0 solid, 1 sliding, 2 crumbling decoy (never holds), 3 solid with a spring, 4 cloud (holds once). */
export type JumpPlatformKind = 0 | 1 | 2 | 3 | 4;
export type JumpPlatform = { id: number; x: number; y: number; w: number; kind: JumpPlatformKind; vx: number; gone: boolean };
/** A water drop: touching it from the side or below puts the flame out, landing on it bounces. */
export type JumpDrop = { id: number; x: number; y: number; vx: number; gone: boolean };
export type JumpState = {
  extreme: boolean;
  rng: number; tick: number; ids: number;
  x: number; y: number; vx: number; vy: number; dir: -1 | 0 | 1; spare: boolean;
  top: number; cam: number; score: number; nextY: number; lastX: number;
  platforms: JumpPlatform[]; drops: JumpDrop[]; dead: boolean; won: boolean;
  /** What happened in the tick that just ran, for sound and effects: 1 bounce, 2 spring, 3 second jump, 4 stomp, 5 crumble. */
  hit: 0 | 1 | 2 | 3 | 4 | 5; soaked: boolean;
};
/** [tick the input applies to, 0 = stop / 1 = left / 2 = right / 3 = second jump] */
export type JumpEvent = [number, 0 | 1 | 2 | 3];

function rand(s: JumpState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 0 at the start, 1 at the goal height. */
function level(y: number) { const d = y / (JUMP_GOAL * JUMP.unitsPerPoint); return d > 1 ? 1 : d < 0 ? 0 : d; }

function addRow(s: JumpState) {
  const d = s.extreme ? Math.min(1, 0.55 + level(s.nextY)) : level(s.nextY), w = Math.floor((s.extreme ? 54 : 72) - 26 * d), margin = w / 2 + 6;
  // The next step is always within a normal bounce, and never further sideways than a flame can drift.
  const reach = s.extreme ? 175 : 150 + 40 * d;
  let x = s.lastX + (rand(s) * 2 - 1) * reach;
  if (x < margin) x = margin + (margin - x) * 0.5;
  if (x > JUMP.width - margin) x = JUMP.width - margin - (x - (JUMP.width - margin)) * 0.5;
  if (x < margin) x = margin;
  if (x > JUMP.width - margin) x = JUMP.width - margin;
  const r = rand(s);
  let kind: JumpPlatformKind = 0, vx = 0;
  if (s.nextY > 600) {
    if (r < (s.extreme ? 0.015 : 0.05)) kind = 3;
    else if (r < 0.05 + 0.4 * d) { kind = 1; vx = (rand(s) < 0.5 ? -1 : 1) * (s.extreme ? 1.5 + 1.8 * d : 0.7 + 1.5 * d); }
    else if (r < 0.1 + 0.62 * d) kind = 4;
  }
  s.platforms.push({ id: ++s.ids, x, y: s.nextY, w, kind, vx, gone: false });
  s.lastX = x;
  const gap = s.extreme ? 118 + rand(s) * 38 : 58 + 62 * d + rand(s) * (26 + 22 * d);
  // Decoys and water drops sit between real steps, off to the side of the way up.
  const extra = rand(s);
  if (s.nextY > 1500 && extra < 0.1 + 0.3 * d) {
    let dx = x + (rand(s) < 0.5 ? -1 : 1) * (110 + rand(s) * 60);
    if (dx < 0) dx += JUMP.width; else if (dx > JUMP.width) dx -= JUMP.width;
    if (dx > margin && dx < JUMP.width - margin) s.platforms.push({ id: ++s.ids, x: dx, y: s.nextY + gap * 0.5, w, kind: 2, vx: 0, gone: false });
  } else if (s.nextY > 4000 && extra > (s.extreme ? 0.55 : 0.93 - 0.2 * d)) {
    s.drops.push({ id: ++s.ids, x: 30 + rand(s) * (JUMP.width - 60), y: s.nextY + gap * 0.5 + 34, vx: (rand(s) < 0.5 ? -1 : 1) * (s.extreme ? 1.3 + 1.1 * d : 0.5 + 1.1 * d), gone: false });
  }
  s.nextY += gap;
}

export function createJump(seed: number, rulesVersion = 0): JumpState {
  const s: JumpState = {
    extreme: rulesVersion === 2, rng: seed | 0, tick: 0, ids: 0, x: JUMP.width / 2, y: 0, vx: 0, vy: JUMP.bounce, dir: 0, spare: true,
    top: 0, cam: -JUMP.fallLine, score: 0, nextY: 70, lastX: JUMP.width / 2,
    platforms: [{ id: 0, x: JUMP.width / 2, y: 0, w: JUMP.width, kind: 0, vx: 0, gone: false }], drops: [],
    dead: false, won: false, hit: 0, soaked: false,
  };
  while (s.nextY < 900) addRow(s);
  return s;
}

/** Advances one 1/60 s step. `dir` is the steering to use from this step on, `jump` asks for the second jump. */
export function stepJump(s: JumpState, dir: -1 | 0 | 1 | null, jump: boolean) {
  if (s.dead || s.won) return;
  s.tick += 1; s.hit = 0;
  if (dir !== null) s.dir = dir;
  if (s.dir !== 0) {
    s.vx += s.dir * JUMP.runAccel;
    if (s.vx > JUMP.runSpeed) s.vx = JUMP.runSpeed; else if (s.vx < -JUMP.runSpeed) s.vx = -JUMP.runSpeed;
  } else s.vx *= JUMP.drag;
  if (jump && s.spare) { s.spare = false; if (s.vy < JUMP.second) s.vy = JUMP.second; s.hit = 3; }
  const before = s.y;
  s.vy -= JUMP.gravity;
  s.x += s.vx; s.y += s.vy;
  if (s.x < 0) s.x += JUMP.width; else if (s.x >= JUMP.width) s.x -= JUMP.width;
  for (const p of s.platforms) {
    if (p.gone) continue;
    if (p.kind === 1) {
      p.x += p.vx;
      if (p.x < p.w / 2) { p.x = p.w / 2; p.vx = -p.vx; } else if (p.x > JUMP.width - p.w / 2) { p.x = JUMP.width - p.w / 2; p.vx = -p.vx; }
    }
    if (s.vy >= 0 || before < p.y || s.y > p.y) continue;
    const dx = s.x - p.x;
    if (dx > p.w / 2 + 9 || dx < -(p.w / 2 + 9)) continue;
    if (p.kind === 2) { p.gone = true; if (s.hit === 0) s.hit = 5; continue; }
    s.y = p.y; s.vy = p.kind === 3 ? JUMP.spring : JUMP.bounce; s.spare = true; s.hit = p.kind === 3 ? 2 : 1;
    if (p.kind === 4) p.gone = true;
    break;
  }
  for (const o of s.drops) {
    if (o.gone) continue;
    o.x += o.vx;
    if (o.x < 16) { o.x = 16; o.vx = -o.vx; } else if (o.x > JUMP.width - 16) { o.x = JUMP.width - 16; o.vx = -o.vx; }
    const dx = s.x - o.x, dy = s.y + 18 - o.y;
    if (dx > 26 || dx < -26 || dy > 30 || dy < -30) continue;
    if (s.vy < 0 && before >= o.y + 8) { o.gone = true; s.vy = JUMP.stomp; s.spare = true; s.hit = 4; }
    else { s.dead = true; s.soaked = true; }
  }
  if (s.y > s.top) s.top = s.y;
  if (s.top - JUMP.lookAhead > s.cam) s.cam = s.top - JUMP.lookAhead;
  while (s.nextY < s.cam + 1000) addRow(s);
  while (s.platforms[0] && s.platforms[0].y < s.cam - 40) s.platforms.shift();
  while (s.drops[0] && s.drops[0].y < s.cam - 60) s.drops.shift();
  if (s.y < s.cam) s.dead = true;
  s.score = Math.floor(s.top / JUMP.unitsPerPoint);
  if (!s.dead && s.score >= JUMP_GOAL) { s.score = JUMP_GOAL; s.won = true; }
}

export function validJumpEvents(events: unknown): events is JumpEvent[] {
  if (!Array.isArray(events) || events.length > JUMP_MAX_EVENTS) return false;
  let last = 0;
  for (const e of events) {
    if (!Array.isArray(e) || e.length !== 2) return false;
    const [t, k] = e as unknown[];
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t < last || t > JUMP_MAX_TICKS || (k !== 0 && k !== 1 && k !== 2 && k !== 3)) return false;
    last = t;
  }
  return true;
}

/** Re-runs a whole attempt from its seed and inputs; stops at the fall, the goal or the reported end. */
export function replayJump(seed: number, events: JumpEvent[], ticks: number, rulesVersion = 0): JumpState {
  const s = createJump(seed, rulesVersion);
  const limit = Math.max(0, Math.min(Math.floor(ticks), JUMP_MAX_TICKS));
  let i = 0;
  while (!s.dead && !s.won && s.tick < limit) {
    const t = s.tick + 1;
    let dir: -1 | 0 | 1 | null = null, jump = false;
    for (let e = events[i]; e && e[0] <= t; e = events[++i]) {
      if (e[0] !== t) continue;
      if (e[1] === 3) jump = true; else dir = e[1] === 1 ? -1 : e[1] === 2 ? 1 : 0;
    }
    stepJump(s, dir, jump);
  }
  return s;
}

export function jumpScoreText(score: number) { return String(Math.max(0, Math.floor(score))).padStart(5, '0'); }
