import { describe, it, expect } from 'vitest';
import { HOME_GAME_INTERVAL_MS, WHEEL_INTERVAL_MS, WHEEL_SEGMENTS, canStartWheel, remainingWheelMs, wheelTarget, parseWheelState } from '@/lib/lucky-wheel';

describe('Winter Gaming rules', () => {
  const eligible = { signedIn: true, ready: true, busy: false, checking: false, failed: false, status: { serverNow: '2026-11-13T15:03:00Z', nextAt: null, segment: null, diamonds: null, prizesAvailable: true }, result: null, now: Date.parse('2026-11-13T15:03:00Z') };
  it('blocks another submission after a 110-diamond win, including unlimited schedules', () => {
    expect(canStartWheel(eligible)).toBe(true);
    expect(canStartWheel({ ...eligible, result: { ...eligible.status, segment: 0, diamonds: 110, spun: true } })).toBe(false);
  });
  it('blocks repeated submissions while the first attempt or its status is being checked', () => {
    expect(canStartWheel({ ...eligible, busy: true })).toBe(false);
    expect(canStartWheel({ ...eligible, checking: true })).toBe(false);
    expect(canStartWheel({ ...eligible, failed: true })).toBe(false);
  });
  it('blocks an attempt throughout its server-authorized 24-hour cooldown', () => {
    expect(canStartWheel({ ...eligible, status: { ...eligible.status, nextAt: new Date(eligible.now + 86400000).toISOString() } })).toBe(false);
  });
  it('alternates every two seconds', () => expect(HOME_GAME_INTERVAL_MS).toBe(2000));
  it('uses a rolling 24 hour interval', () => {
    expect(WHEEL_INTERVAL_MS).toBe(86400000);
    const now = Date.parse('2026-11-07T17:40:00Z');
    const next = new Date(now + WHEEL_INTERVAL_MS).toISOString();
    expect(remainingWheelMs(next, now + 86399000)).toBe(1000);
    expect(remainingWheelMs(next, now + 86400000)).toBe(0);
  });
  it('has the approved 110, 572, 1166 and 2398 diamond prize segments', () => {
    expect(WHEEL_SEGMENTS.filter(v => v > 0)).toEqual([110,572,1166,2398]);
    expect(WHEEL_SEGMENTS.filter(v => v === 0)).toHaveLength(4);
  });
  it('places 2398 diamonds between two try-again segments', () => {
    expect(WHEEL_SEGMENTS[6]).toBe(2398);
    expect(WHEEL_SEGMENTS[5]).toBe(0);
    expect(WHEEL_SEGMENTS[7]).toBe(0);
  });
  it('accepts a 2000 diamond demo response', () => {
    expect(parseWheelState({ serverNow: '2026-11-07T17:40:00Z', nextAt: null, segment: 6, diamonds: 2000, prizesAvailable: false }).diamonds).toBe(2000);
  });
  it('lands each result underneath the icy pointer', () => {
    for (let i = 0; i < 8; i++) {
      const angle = wheelTarget(1822.5, i);
      expect((angle + i * 45 + 22.5) % 360).toBe(0);
      expect(angle - 1822.5).toBeGreaterThanOrEqual(1800);
    }
  });
  it('reads the server-authorized prize mode', () => {
    const data = { serverNow: '2026-11-07T17:40:00Z', nextAt: null, segment: null, diamonds: null, prizesAvailable: false };
    expect(parseWheelState(data).prizesAvailable).toBe(false);
    expect(parseWheelState({ ...data, prizesAvailable: true }).prizesAvailable).toBe(true);
    expect(() => parseWheelState({ ...data, prizesAvailable: 'true' })).toThrow();
  });
});