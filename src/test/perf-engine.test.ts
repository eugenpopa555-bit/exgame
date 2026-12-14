import { describe, expect, it } from 'vitest';
import { startingTier, tierAfterFrames } from '@/lib/perf-engine';
import { cacheCleanDue } from '@/lib/app-cache';

describe('performance tier', () => {
  it('gives weak phones and the computer build the light effects', () => {
    expect(startingTier({ memory: 2, cores: 8 })).toBe('low');
    expect(startingTier({ memory: 8, cores: 8, pc: true })).toBe('low');
    expect(startingTier({ memory: 8, cores: 8 })).toBe('high');
    expect(startingTier({ memory: 4, cores: 8 })).toBe('mid');
  });
  it('keeps a lower tier measured earlier but never raises above the device guess', () => {
    expect(startingTier({ memory: 8, cores: 8, saved: 'low' })).toBe('low');
    expect(startingTier({ memory: 2, cores: 8, saved: 'high' })).toBe('low');
  });
  it('steps down one tier only after sustained slow frames', () => {
    expect(tierAfterFrames('high', Array(90).fill(33))).toBe('mid');
    expect(tierAfterFrames('mid', Array(90).fill(33))).toBe('low');
    expect(tierAfterFrames('high', [...Array(80).fill(16), ...Array(10).fill(200)])).toBe('high');
    expect(tierAfterFrames('high', Array(10).fill(100))).toBe('high');
  });
});

describe('cleaning page', () => {
  it('is offered once per day', () => {
    expect(cacheCleanDue(null, '2026-12-14')).toBe(true);
    expect(cacheCleanDue('2026-12-14', '2026-12-14')).toBe(false);
    expect(cacheCleanDue('2026-12-13', '2026-12-14')).toBe(true);
  });
});
