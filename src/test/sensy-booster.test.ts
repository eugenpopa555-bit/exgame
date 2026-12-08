import { describe, expect, it } from 'vitest';
import { BOOSTER_DEFAULT, boostMove, limitEnd, normalizeBooster, smoothFactor } from '@/lib/sensy-booster';

const base = { ...BOOSTER_DEFAULT, sensX: 100, sensY: 100, dragPower: 0, maxDrag: 0, angle: 0 };

describe('EX SENSY BOOSTER movement', () => {
  it('amplifies each axis by its own sensitivity up to 200%', () => {
    expect(boostMove(10, 10, { ...base, sensX: 200, sensY: 50 })).toEqual({ x: 20, y: 5 });
    expect(boostMove(10, 10, { ...base, sensX: 0, sensY: 0 })).toEqual({ x: 0, y: 0 });
  });
  it('stops the movement at the maximum drag limit', () => {
    const out = boostMove(0, -500, { ...base, maxDrag: 120 });
    expect(out.x).toBeCloseTo(0);
    expect(out.y).toBeCloseTo(-120);
    const diagonal = boostMove(300, -400, { ...base, maxDrag: 100 });
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(100);
  });
  it('leaves movement unlimited when the limit is 0', () => {
    expect(boostMove(0, -500, base).y).toBeCloseTo(-500);
  });
  it('drag power strengthens only the upward movement', () => {
    expect(boostMove(0, -10, { ...base, dragPower: 50 }).y).toBeCloseTo(-15);
    expect(boostMove(0, 10, { ...base, dragPower: 50 }).y).toBeCloseTo(10);
  });
  it('the angle leans an upward drag right when positive and left when negative', () => {
    expect(boostMove(0, -10, { ...base, angle: 30 }).x).toBeGreaterThan(0);
    expect(boostMove(0, -10, { ...base, angle: -30 }).x).toBeLessThan(0);
    expect(limitEnd({ ...base, maxDrag: 100, angle: 0 })).toEqual({ x: 0, y: -100 });
  });
  it('smoothness 0 is instant and 100 still moves', () => {
    expect(smoothFactor(0)).toBe(1);
    expect(smoothFactor(100)).toBeGreaterThan(0);
  });
  it('repairs saved values outside the bars', () => {
    const s = normalizeBooster({ sensX: 999, sensY: -5, size: 2, x: 4, locked: true, angle: 'x' });
    expect(s).toMatchObject({ sensX: 200, sensY: 0, size: 36, x: 1, locked: true, angle: 0, enabled: false });
  });
});
