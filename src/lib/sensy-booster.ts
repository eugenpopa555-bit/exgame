/** EX SENSY BOOSTER PRO: pure settings and movement maths, shared by the panel and its tests. */
export type Booster = {
  enabled: boolean; locked: boolean;
  /** Button centre, as a share (0–1) of the screen or practice area. */
  x: number; y: number;
  size: number; opacity: number;
  sensX: number; sensY: number;
  dragPower: number;
  /** Longest allowed movement in screen points; 0 means no limit. */
  maxDrag: number;
  /** Degrees: negative leans left, 0 is straight up, positive leans right. */
  angle: number;
  smooth: number;
};

export const BOOSTER_RANGE = {
  size: [36, 120], opacity: [10, 100], sensX: [0, 200], sensY: [0, 200],
  dragPower: [0, 100], maxDrag: [0, 300], angle: [-45, 45], smooth: [0, 100],
} as const satisfies Record<string, readonly [number, number]>;
export type BoosterNumber = keyof typeof BOOSTER_RANGE;

export const BOOSTER_DEFAULT: Booster = {
  enabled: false, locked: false, x: 0.78, y: 0.72, size: 64, opacity: 60,
  sensX: 100, sensY: 100, dragPower: 30, maxDrag: 120, angle: 0, smooth: 40,
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Repairs anything read from storage so the panel never shows values outside its bars. */
export function normalizeBooster(raw: unknown): Booster {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (key: string, lo: number, hi: number, fallback: number) => {
    const v = r[key];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
  };
  const out: Booster = {
    ...BOOSTER_DEFAULT,
    enabled: r['enabled'] === true,
    locked: r['locked'] === true,
    x: num('x', 0, 1, BOOSTER_DEFAULT.x),
    y: num('y', 0, 1, BOOSTER_DEFAULT.y),
  };
  for (const key of Object.keys(BOOSTER_RANGE) as BoosterNumber[]) {
    const [lo, hi] = BOOSTER_RANGE[key];
    out[key] = Math.round(num(key, lo, hi, BOOSTER_DEFAULT[key]));
  }
  return out;
}

/**
 * Turns the finger's movement since touch-down into the boosted movement:
 * X/Y sensitivity scale each axis, drag power strengthens the upward part,
 * the angle leans the result left or right, and the limit stops it at maxDrag.
 */
export function boostMove(dx: number, dy: number, s: Booster): { x: number; y: number } {
  let x = (dx * s.sensX) / 100;
  let y = (dy * s.sensY) / 100;
  if (y < 0) y *= 1 + s.dragPower / 100;
  const a = (s.angle * Math.PI) / 180;
  const rx = x * Math.cos(a) - y * Math.sin(a);
  const ry = x * Math.sin(a) + y * Math.cos(a);
  x = rx; y = ry;
  const length = Math.hypot(x, y);
  if (s.maxDrag > 0 && length > s.maxDrag) {
    x = (x / length) * s.maxDrag;
    y = (y / length) * s.maxDrag;
  }
  return { x, y };
}

/** Share of the remaining distance covered each frame: 1 is instant, small is very smooth. */
export const smoothFactor = (smooth: number) => 1 - (clamp(smooth, 0, 100) / 100) * 0.92;

/** End of the limit line, measured from the button centre. */
export function limitEnd(s: Booster): { x: number; y: number } {
  const a = (s.angle * Math.PI) / 180;
  return { x: Math.sin(a) * s.maxDrag, y: -Math.cos(a) * s.maxDrag };
}
