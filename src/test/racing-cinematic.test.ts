import { describe, it, expect } from 'vitest';
import { finishCinematic } from '@/game/diamond-racing/cinematic-rules';

describe('race finish clips', () => {
  it('does not celebrate fewer than 100 diamonds', () => {
    expect(finishCinematic('won', 99, false, null, 'me')).toBe('disappointed');
  });
  it('celebrates a qualifying solo finish', () => {
    expect(finishCinematic('won', 100, false, null, 'me')).toBe('victory');
  });
  it('shows defeat on time expiry', () => {
    expect(finishCinematic('lost', 160, false, null, 'me')).toBe('disappointed');
  });
  it('waits for the confirmed versus winner', () => {
    expect(finishCinematic('won', 0, true, null, 'me')).toBeNull();
    expect(finishCinematic('won', 0, true, 'me', 'me')).toBe('victory');
    expect(finishCinematic('won', 0, true, 'friend', 'me')).toBe('disappointed');
  });
  it('never starts a clip during gameplay', () => {
    expect(finishCinematic('running', 100, false, null, 'me')).toBeNull();
  });
});