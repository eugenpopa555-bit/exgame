export const CONTROL_LAYOUT_KEY = 'exg-racing-hud-v1';
export const CONTROL_IDS = ['steer', 'left', 'right', 'brake', 'throttle'] as const;
export type ControlId = typeof CONTROL_IDS[number];
export type ControlPlacement = { x: number; y: number; scale: number; opacity: number };
export type ControlLayout = Record<ControlId, ControlPlacement>;
const bounded = (n: unknown, fallback: number, min: number, max: number) => typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
export function defaultControlLayout(side: 'left' | 'right' = 'left'): ControlLayout {
  const swap = (x: number) => side === 'right' ? 1 - x : x;
  return {
    steer: { x: swap(.13), y: .76, scale: 1, opacity: 1 },
    left: { x: swap(.07), y: .8, scale: 1, opacity: 1 },
    right: { x: swap(.2), y: .8, scale: 1, opacity: 1 },
    brake: { x: swap(.79), y: .8, scale: 1, opacity: 1 },
    throttle: { x: swap(.92), y: .78, scale: 1, opacity: 1 },
  };
}
export function normalizeControlLayout(value: unknown, side: 'left' | 'right' = 'left'): ControlLayout {
  const defaults = defaultControlLayout(side);
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(CONTROL_IDS.map(id => {
    const raw = source[id];
    const p = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
    return [id, { x: bounded(p['x'], defaults[id].x, 0, 1), y: bounded(p['y'], defaults[id].y, 0, 1), scale: bounded(p['scale'], 1, .65, 1.8), opacity: bounded(p['opacity'], 1, .35, 1) }];
  })) as ControlLayout;
}
export function controlBox(id: ControlId, placement: ControlPlacement, width: number, height: number, tilt = false) {
  const unit = Math.min(1, width / 844, height / 390);
  const w = (id === 'steer' ? tilt ? 168 : 132 : 74) * unit * placement.scale;
  const h = (id === 'steer' ? tilt ? 108 : 132 : id === 'throttle' ? 90 : 74) * unit * placement.scale;
  const x = Math.max(w / 2 + 8, Math.min(width - w / 2 - 8, placement.x * width));
  const y = Math.max(h / 2 + 8, Math.min(height - h / 2 - 8, placement.y * height));
  return { width: w, height: h, left: x - w / 2, top: y - h / 2 };
}