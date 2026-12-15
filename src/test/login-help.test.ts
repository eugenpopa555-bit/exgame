import { expect, it } from 'vitest';
import { loginHelpDue, loginHelpMailto, loginHelpMessage } from '../lib/login-help';

it('offers help only after several wrong passwords', () => {
  expect(loginHelpDue(0)).toBe(false);
  expect(loginHelpDue(2)).toBe(false);
  expect(loginHelpDue(3)).toBe(true);
  expect(loginHelpDue(7)).toBe(true);
});

it('the ready message carries the typed ID in both languages and goes to the owner', () => {
  expect(loginHelpMessage('2709490297', 'ro').body).toContain('2709490297');
  expect(loginHelpMessage('2709490297', 'ru').body).toContain('2709490297');
  const link = loginHelpMailto('2709490297', 'ro');
  expect(link.startsWith('mailto:eugenpopa555@gmail.com?subject=')).toBe(true);
  expect(decodeURIComponent(link)).toContain('ID-ul meu Free Fire: 2709490297');
});
