import { expect, it } from 'vitest';
import { normalizeFfKey, normalizeFfKeyLabel, pickFfKey } from '@/lib/ff-keys';

it('a key saved from Admin replaces the project secret', () => {
  expect(pickFfKey('admin-key-123', 'secret-key-456')).toEqual({ key: 'admin-key-123', source: 'admin' });
});
it('deleting every Admin key falls back to the project secret', () => {
  expect(pickFfKey(null, 'secret-key-456')).toEqual({ key: 'secret-key-456', source: 'secret' });
});
it('no key anywhere means no provider key', () => {
  expect(pickFfKey(null, undefined)).toEqual({ key: null, source: 'none' });
});
it('pasted keys lose surrounding spaces but broken keys are refused', () => {
  expect(normalizeFfKey('  abcdefgh1234  ')).toBe('abcdefgh1234');
  expect(normalizeFfKey('short')).toBeNull();
  expect(normalizeFfKey('abcd efgh 1234')).toBeNull();
  expect(normalizeFfKey('x'.repeat(513))).toBeNull();
});
it('labels are single-line and at most 40 characters', () => {
  expect(normalizeFfKeyLabel('  Cheia \n nouă  ')).toBe('Cheia nouă');
  expect(normalizeFfKeyLabel('y'.repeat(60))).toHaveLength(40);
});
