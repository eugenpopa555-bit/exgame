import { expect, it } from 'vitest';
import { kwPlusAction } from '@/lib/kw-entry';

it('allows an ordinary clan member to open chat without their leader', () => {
  expect(kwPlusAction(false)).toBe('chat');
});

it('preserves the leader-only challenge acceptance action', () => {
  expect(kwPlusAction(true)).toBe('accept');
});