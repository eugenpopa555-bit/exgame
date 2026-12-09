import { expect, it } from 'vitest';
import { needsOwnPassword, temporaryPassword } from '../lib/password-recovery';

it('builds an 8-character temporary password without look-alike characters', () => {
  const pw = temporaryPassword(new Uint8Array([0, 1, 2, 30, 31, 200, 255, 77]));
  expect(pw).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
  expect(temporaryPassword(new Uint8Array(8).fill(0))).toBe('22222222');
  expect(() => temporaryPassword(new Uint8Array(4))).toThrow();
});

it('asks for an own password only while the administrator mark is set', () => {
  expect(needsOwnPassword({ temp_password: true })).toBe(true);
  expect(needsOwnPassword({ temp_password: false })).toBe(false);
  expect(needsOwnPassword({ temp_password: 'true' })).toBe(false);
  expect(needsOwnPassword({})).toBe(false);
  expect(needsOwnPassword(undefined)).toBe(false);
});
