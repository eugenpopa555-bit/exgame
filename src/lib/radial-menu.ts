/** Pure geometry and gesture rules for the Home semicircular menu. */
export const RADIAL_IDS = ['shop', 'gaming', 'sensi', 'calendar', 'flame', 'posts', 'wallet', 'tickets', 'bank', 'album', 'music', 'ai'] as const;
export type RadialId = (typeof RADIAL_IDS)[number];
export const RADIAL_GUIDE_KEY = 'exg-guide:home-radial-menu';
/** Second step: the player learns to hold a finger on a button so EX AI explains it. */
export const RADIAL_HOLD_GUIDE_KEY = 'exg-guide:home-radial-hold';
export const AUTO_ROTATE_MS = 3000;
export const IDLE_RESUME_MS = 5000;
export const TAP_SLOP_PX = 9;

/** Signed distance (in slots) of an item from the centre, wrapped so the ring is endless. */
export function slotOffset(index: number, position: number, count: number): number {
  const raw = (((index - position) % count) + count) % count;
  return raw > count / 2 ? raw - count : raw;
}

/** Index of the item currently in the centre. */
export function centerIndex(position: number, count: number): number {
  return ((Math.round(position) % count) + count) % count;
}

/** Only three icons show: the centre one and its two neighbours. */
export function slotLook(offset: number) {
  const d = Math.abs(offset);
  return { scale: 1.22 - 0.4 * Math.min(1, d), opacity: Math.max(0, Math.min(1, (1.6 - d) / 0.5)) };
}

/** Where a released swipe settles: inertia follows finger speed, bounded, and always snaps to an icon. */
export function releaseTarget(position: number, slotsPerSecond: number): number {
  const carry = Math.max(-3, Math.min(3, slotsPerSecond * 0.28));
  return Math.round(position + carry);
}

export const isTap = (dx: number, dy: number) => Math.hypot(dx, dy) < TAP_SLOP_PX;

/** Arc from the top-right corner, bulging left, to the bottom-right corner of a w×h stage. */
export function arcGeometry(w: number, h: number) {
  const bulge = Math.max(108, Math.min(168, w * 0.34));
  const half = h / 2;
  const radius = (half * half + bulge * bulge) / (2 * bulge);
  const cx = w + radius - bulge;
  const cy = half;
  const step = Math.asin(Math.min(0.92, (h * 0.29) / radius));
  const maxAngle = Math.asin(Math.min(1, half / radius));
  const point = (angle: number) => ({ x: cx - radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  return { radius, cx, cy, step, maxAngle, point, path: `M ${w} 0 A ${radius} ${radius} 0 0 0 ${w} ${h}` };
}

/** Where the Home launcher sits, as a share of the area it may occupy (0..1 on each axis). */
export type LauncherSpot = { x: number; y: number };
export const LAUNCHER_SPOT_DEFAULT: LauncherSpot = { x: 1, y: 0.5 };
const APP_COLUMN = 448, LAUNCHER_EDGE = 8, LAUNCHER_TOP = 64, LAUNCHER_BOTTOM = 96;
const unit = (v: number) => Math.min(1, Math.max(0, v));

/** The launcher stays inside the app column, below the header and above the bottom navigation. */
function launcherBounds(w: number, h: number, size: number) {
  const left = Math.max(0, (w - APP_COLUMN) / 2) + LAUNCHER_EDGE;
  const right = Math.max(left, Math.min(w, (w + APP_COLUMN) / 2) - LAUNCHER_EDGE - size);
  const top = LAUNCHER_TOP;
  const bottom = Math.max(top, h - LAUNCHER_BOTTOM - size);
  return { left, right, top, bottom };
}

export function launcherPixels(spot: LauncherSpot, w: number, h: number, size: number) {
  const b = launcherBounds(w, h, size);
  return { x: b.left + (b.right - b.left) * unit(spot.x), y: b.top + (b.bottom - b.top) * unit(spot.y) };
}

export function launcherSpot(x: number, y: number, w: number, h: number, size: number): LauncherSpot {
  const b = launcherBounds(w, h, size);
  return {
    x: b.right > b.left ? unit((x - b.left) / (b.right - b.left)) : LAUNCHER_SPOT_DEFAULT.x,
    y: b.bottom > b.top ? unit((y - b.top) / (b.bottom - b.top)) : LAUNCHER_SPOT_DEFAULT.y,
  };
}

export function parseLauncherSpot(value: string | null): LauncherSpot | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value) as { x?: unknown; y?: unknown } | null;
    if (!v || typeof v.x !== 'number' || typeof v.y !== 'number' || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return null;
    return { x: unit(v.x), y: unit(v.y) };
  } catch { return null; }
}
