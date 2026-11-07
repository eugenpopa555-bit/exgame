import { describe, it, expect } from 'vitest';
import { HOME_GAME_INTERVAL_MS, WHEEL_INTERVAL_MS, WHEEL_SEGMENTS, remainingWheelMs, wheelTarget, parseWheelState } from '@/lib/lucky-wheel';

describe('Winter Gaming rules', () => {
  it('alternates every two seconds', () => expect(HOME_GAME_INTERVAL_MS).toBe(2000));
  it('uses a rolling 24 hour interval', () => {
    expect(WHEEL_INTERVAL_MS).toBe(86400000);
    const now = Date.parse('2026-11-07T17:40:00Z');
    const next = new Date(now + WHEEL_INTERVAL_MS).toISOString();
    expect(remainingWheelMs(next, now + 86399000)).toBe(1000);
    expect(remainingWheelMs(next, now + 86400000)).toBe(0);
  });
  it('has only 100, 500 and 1000 diamond prize segments and several retries', () => {
    expect(WHEEL_SEGMENTS.filter(v => v > 0)).toEqual([100,500,1000]);
    expect(WHEEL_SEGMENTS.filter(v => v === 0)).toHaveLength(5);
  });
  it('lands each result underneath the icy pointer', () => {
    for (let i = 0; i < 8; i++) {
      const angle = wheelTarget(1822.5, i);
      expect((angle + i * 45 + 22.5) % 360).toBe(0);
      expect(angle - 1822.5).toBeGreaterThanOrEqual(1800);
    }
  });
  it('rejects real prize availability while fulfillment is unavailable', () => {
    const data = { serverNow: '2026-11-07T17:40:00Z', nextAt: null, segment: null, diamonds: null, prizesAvailable: false };
    expect(parseWheelState(data).prizesAvailable).toBe(false);
    expect(() => parseWheelState({ ...data, prizesAvailable: true })).toThrow();
  });
});