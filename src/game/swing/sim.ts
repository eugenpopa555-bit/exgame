/**
 * EX DRAGON SWING rules. Pure and deterministic: the browser plays this simulation and the
 * server replays the same seed and inputs to compute the score itself.
 * Only +, -, *, /, comparisons, Math.floor/imul/sqrt are used so both sides agree exactly.
 */
export const SWING_GOAL = 15_000;
export const SWING_PRIZE = 210;
export const SWING_HZ = 60;
export const SWING_MAX_TICKS = 108_000;
export const SWING_MAX_EVENTS = 30_000;

export const SWING = {
  lives: 3,
  gravity: 0.5,
  /** How far the light rope reaches, and how short it reels itself in while holding. */
  reach: 460, minLen: 200, reel: 0.5,
  /** Forward push while swinging under a crystal, and the fastest the dragon may move. */
  push: 0.07, maxSpeed: 17,
  top: 980, safeTicks: 90,
  /** A cracked crystal holds this many ticks. */
  crackTicks: 80,
  /** Diamonds needed for the dragon's fury, how long it lasts and how fast it flies. */
  furyNeed: 15, furyTicks: 300, furySpeed: 19, furyY: 560, magnet: 150,
  grab: 48, mine: 40,
  unitsPerPoint: 26, gemPoints: 5, heartPoints: 50, minePoints: 10,
  view: 1900,
} as const;

/** 0 crystal, 1 cracked crystal (breaks), 2 diamond, 3 heart, 4 spiked mine, 5 crystal that floats up and down. */
export type SwingKind = 0 | 1 | 2 | 3 | 4 | 5;
export type SwingItem = { id: number; x: number; y: number; base: number; kind: SwingKind; hp: number; gone: boolean };
export type SwingState = {
  rng: number; tick: number; ids: number;
  x: number; y: number; vx: number; vy: number;
  /** Id of the crystal the rope holds, 0 when flying free. */
  hook: number; len: number; hold: boolean;
  far: number; lives: number; safe: number; charge: number; fury: number;
  gems: number; bonus: number; score: number; nextX: number; lastKind: SwingKind;
  items: SwingItem[]; dead: boolean; won: boolean;
  /** What happened in the tick that just ran: 1 diamond, 2 heart, 3 rope attached, 4 hit a mine, 5 let go, 6 fell, 7 fury starts, 8 fury ends, 9 crystal broke, 10 mine smashed in fury. */
  hit: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
};
/** [tick the input applies to, 1 = finger down / 0 = finger up] */
export type SwingEvent = [number, 0 | 1];

function rand(s: SwingState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const GOAL_X = SWING_GOAL * SWING.unitsPerPoint;
/** 0 at the start, 1 at the distance where the goal is reached without any diamonds. */
function level(x: number) { const d = x / GOAL_X; return d > 1 ? 1 : d < 0 ? 0 : d; }
const isAnchor = (k: SwingKind) => k === 0 || k === 1 || k === 5;
const item = (s: SwingState, x: number, y: number, kind: SwingKind): SwingItem => ({ id: ++s.ids, x, y, base: y, kind, hp: SWING.crackTicks, gone: false });

function addCrystal(s: SwingState) {
  const x = s.nextX, d = level(x);
  const gap = 300 + 80 * d + rand(s) * 70;
  const spread = 50 + 100 * d;
  let y = 640 + (rand(s) * 2 - 1) * spread;
  if (y < 540) y = 540; else if (y > 800) y = 800;
  const r = rand(s);
  let kind: SwingKind = 0;
  if (x > 2500 && s.lastKind === 0) {
    if (r < 0.07 + 0.13 * d) kind = 1;
    else if (r < 0.14 + 0.25 * d) kind = 5;
  }
  s.lastKind = kind;
  const arc = rand(s) < 0.6, low = y - 300;
  if (arc) s.items.push(item(s, x - 80, low + 22, 2));
  s.items.push(item(s, x, y, kind));
  if (arc) { s.items.push(item(s, x, low, 2)); s.items.push(item(s, x + 80, low + 22, 2)); }
  const mid = x + gap * 0.5, extra = rand(s), where = rand(s);
  if (extra < 0.012) s.items.push(item(s, mid, y - 60, 3));
  else if (x > 3500 && extra < 0.1 + 0.26 * d) s.items.push(item(s, mid, where < 0.6 ? y - 430 - where * 60 : y + 150, 4));
  else if (extra > 0.62) { s.items.push(item(s, mid - 45, y - 90, 2)); s.items.push(item(s, mid + 45, y - 90, 2)); }
  s.nextX = x + gap;
}

export function createSwing(seed: number): SwingState {
  const s: SwingState = {
    rng: seed | 0, tick: 0, ids: 0, x: 0, y: 520, vx: 6, vy: 3, hook: 0, len: 0, hold: false,
    far: 0, lives: SWING.lives, safe: 0, charge: 0, fury: 0, gems: 0, bonus: 0, score: 0, nextX: 240, lastKind: 0,
    items: [], dead: false, won: false, hit: 0,
  };
  while (s.nextX < SWING.view) addCrystal(s);
  return s;
}

/** The crystal the rope would take now: the nearest one ahead and above, else the nearest one above. */
export function swingTarget(s: SwingState): SwingItem | null {
  let best: SwingItem | null = null, bestD = SWING.reach * SWING.reach, back: SwingItem | null = null, backD = bestD;
  for (const it of s.items) {
    if (it.gone || !isAnchor(it.kind) || it.y < s.y + 30) continue;
    const dx = it.x - s.x, dy = it.y - s.y, d = dx * dx + dy * dy;
    if (dx > 10) { if (d < bestD) { best = it; bestD = d; } }
    else if (dx > -200 && d < backD) { back = it; backD = d; }
  }
  return best ?? back;
}

/** Advances one 1/60 s step. `hold` is whether the finger is down during this step. */
export function stepSwing(s: SwingState, hold: boolean) {
  if (s.dead || s.won) return;
  s.tick += 1; s.hit = 0; s.hold = hold;
  if (s.safe > 0) s.safe -= 1;
  // Floating crystals move on a triangle wave.
  for (const it of s.items) {
    if (it.kind !== 5) continue;
    const p = (s.tick + it.id * 37) % 240, t = p < 120 ? p / 120 : 2 - p / 120;
    it.y = it.base + 80 * (2 * t - 1);
  }
  let anchor: SwingItem | null = null;
  if (s.hook) { for (const it of s.items) if (it.id === s.hook && !it.gone) { anchor = it; break; } if (!anchor) s.hook = 0; }

  if (s.fury > 0) {
    s.fury -= 1; s.hook = 0; anchor = null;
    s.vx = SWING.furySpeed; s.vy = (SWING.furyY - s.y) * 0.08;
    if (s.fury === 0) { s.vx = 11; s.vy = 5; s.safe = SWING.safeTicks; s.hit = 8; }
  } else {
    if (!hold && anchor) { s.hook = 0; anchor = null; s.hit = 5; }
    else if (hold && !anchor) {
      const t = swingTarget(s);
      if (t) {
        const dx = s.x - t.x, dy = s.y - t.y;
        anchor = t; s.hook = t.id; s.len = Math.sqrt(dx * dx + dy * dy); s.hit = 3;
      }
    }
    s.vy -= SWING.gravity;
  }
  s.x += s.vx; s.y += s.vy;

  if (anchor) {
    if (s.len > SWING.minLen) { s.len -= SWING.reel; if (s.len < SWING.minLen) s.len = SWING.minLen; }
    const dx = s.x - anchor.x, dy = s.y - anchor.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d > s.len && d > 0) {
      const nx = dx / d, ny = dy / d;
      s.x = anchor.x + nx * s.len; s.y = anchor.y + ny * s.len;
      const out = s.vx * nx + s.vy * ny;
      if (out > 0) { s.vx -= out * nx; s.vy -= out * ny; }
      if (dy < 0) s.vx += SWING.push;
    }
    if (anchor.kind === 1) {
      anchor.hp -= 1;
      if (anchor.hp <= 0) { anchor.gone = true; s.hook = 0; s.hit = 9; }
    }
  }
  if (s.fury === 0) {
    const v2 = s.vx * s.vx + s.vy * s.vy, max = SWING.maxSpeed;
    if (v2 > max * max) { const k = max / Math.sqrt(v2); s.vx *= k; s.vy *= k; }
  }
  if (s.y > SWING.top) { s.y = SWING.top; if (s.vy > 0) s.vy = 0; }

  const fury = s.fury > 0;
  for (const it of s.items) {
    if (it.gone || isAnchor(it.kind)) continue;
    const dx = it.x - s.x, dy = it.y - s.y, d2 = dx * dx + dy * dy;
    if (it.kind === 4) {
      if (d2 > SWING.mine * SWING.mine) continue;
      if (fury) { it.gone = true; s.bonus += SWING.minePoints; s.hit = 10; }
      else if (s.safe === 0) {
        it.gone = true; s.lives -= 1; s.safe = SWING.safeTicks; s.charge = 0; s.hit = 4;
        if (s.lives <= 0) s.dead = true;
      }
      continue;
    }
    const r = fury ? SWING.magnet : SWING.grab;
    if (d2 > r * r) continue;
    it.gone = true;
    if (it.kind === 2) { s.gems += 1; s.bonus += SWING.gemPoints; if (!fury) s.charge += 1; if (s.hit === 0 || s.hit === 3 || s.hit === 5) s.hit = 1; }
    else { if (s.lives < SWING.lives) s.lives += 1; else s.bonus += SWING.heartPoints; s.hit = 2; }
  }
  if (!s.dead && !fury && s.charge >= SWING.furyNeed) { s.charge = 0; s.fury = SWING.furyTicks; s.hook = 0; s.hit = 7; }

  // The abyss: one heart, then the dragon is thrown back up toward the next crystal.
  if (!s.dead && s.y < 0) {
    s.lives -= 1; s.charge = 0; s.hook = 0; s.hit = 6;
    if (s.lives <= 0) s.dead = true;
    else {
      let next: SwingItem | null = null;
      for (const it of s.items) if (!it.gone && isAnchor(it.kind) && it.x > s.x + 260) { next = it; break; }
      if (next) { s.x = next.x - 250; s.y = next.y - 150; } else s.y = 500;
      s.vx = 7; s.vy = 6; s.safe = SWING.safeTicks;
    }
  }
  if (s.x > s.far) s.far = s.x;
  while (s.nextX < s.far + SWING.view) addCrystal(s);
  while (s.items[0] && s.items[0].x < s.far - 700) s.items.shift();
  s.score = Math.floor(s.far / SWING.unitsPerPoint) + s.bonus;
  if (!s.dead && s.score >= SWING_GOAL) { s.score = SWING_GOAL; s.won = true; }
}

export function validSwingEvents(events: unknown): events is SwingEvent[] {
  if (!Array.isArray(events) || events.length > SWING_MAX_EVENTS) return false;
  let last = 0;
  for (const e of events) {
    if (!Array.isArray(e) || e.length !== 2) return false;
    const [t, k] = e as unknown[];
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t < last || t > SWING_MAX_TICKS || (k !== 0 && k !== 1)) return false;
    last = t;
  }
  return true;
}

/** Re-runs a whole attempt from its seed and inputs; stops at the last fall, the goal or the reported end. */
export function replaySwing(seed: number, events: SwingEvent[], ticks: number): SwingState {
  const s = createSwing(seed);
  const limit = Math.max(0, Math.min(Math.floor(ticks), SWING_MAX_TICKS));
  let i = 0, hold = false;
  while (!s.dead && !s.won && s.tick < limit) {
    const t = s.tick + 1;
    for (let e = events[i]; e && e[0] <= t; e = events[++i]) if (e[0] === t) hold = e[1] === 1;
    stepSwing(s, hold);
  }
  return s;
}

export function swingScoreText(score: number) { return String(Math.max(0, Math.floor(score))).padStart(5, '0'); }
