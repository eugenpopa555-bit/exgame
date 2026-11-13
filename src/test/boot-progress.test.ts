import { describe, expect, it } from 'vitest';
import { bootProgress } from '@/lib/boot-progress';

describe('application preparation', () => {
  it('starts at 1 and never claims 100 before the app is ready', () => {
    expect(bootProgress(0, false)).toBe(1);
    expect(bootProgress(60000, false)).toBe(94);
    expect(bootProgress(1000, false)).toBeGreaterThan(bootProgress(0, false));
  });
  it('reports 100 only when readiness has been confirmed', () => {
    expect(bootProgress(0, true)).toBe(100);
    expect(bootProgress(60000, true)).toBe(100);
  });
});