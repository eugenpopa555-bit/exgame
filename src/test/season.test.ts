import { describe, it, expect } from 'vitest';
import { winterEnabled, seasonInput } from '@/lib/season';

describe('global visual season', () => {
  it('keeps winter enabled until the administrator disables it', () => {
    expect(winterEnabled(undefined)).toBe(true);
    expect(winterEnabled({ winter_enabled: true })).toBe(true);
  });
  it('normal mode disables winter and can be switched back', () => {
    expect(winterEnabled({ winter_enabled: false })).toBe(false);
    expect(seasonInput({ enabled: true })).toEqual({ enabled: true });
    expect(seasonInput({ enabled: false })).toEqual({ enabled: false });
  });
  it('rejects non-boolean switch values', () => {
    expect(() => seasonInput({ enabled: 'false' } as unknown as { enabled: boolean })).toThrow('Invalid season');
  });
});