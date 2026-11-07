export const WHEEL_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const HOME_GAME_INTERVAL_MS = 2000;
export const WHEEL_SEGMENTS = [100, 0, 500, 0, 1000, 0, 2000, 0] as const;
export type WheelState = { serverNow: string; nextAt: string | null; segment: number | null; diamonds: number | null; prizesAvailable: false; spun?: boolean };
export function remainingWheelMs(nextAt: string | null, now: number) {
  return nextAt ? Math.max(0, Date.parse(nextAt) - now) : 0;
}
export function wheelTarget(previous: number, segment: number) {
  const target = (360 - (segment * 45 + 22.5)) % 360;
  return previous + 360 * 5 + ((target - previous % 360 + 360) % 360);
}
export function parseWheelState(value: unknown): WheelState {
  if (!value || typeof value !== 'object') throw new Error('Invalid wheel response');
  const v = value as Record<string, unknown>;
  if (typeof v['serverNow'] !== 'string' || !Number.isFinite(Date.parse(v['serverNow'])) || (v['nextAt'] !== null && (typeof v['nextAt'] !== 'string' || !Number.isFinite(Date.parse(v['nextAt'])))) || (v['segment'] !== null && (typeof v['segment'] !== 'number' || !Number.isInteger(v['segment']) || v['segment'] < 0 || v['segment'] > 7)) || (v['diamonds'] !== null && ![0,100,500,1000,2000].includes(Number(v['diamonds']))) || v['prizesAvailable'] !== false) throw new Error('Invalid wheel response');
  return { serverNow: v['serverNow'], nextAt: v['nextAt'] as string | null, segment: v['segment'] as number | null, diamonds: v['diamonds'] as number | null, prizesAvailable: false, spun: v['spun'] === true };
}