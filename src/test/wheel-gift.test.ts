import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const sql = readFileSync('drizzle/migrations/0124_wheel_gift_prizes.sql', 'utf8');
const spin = sql.slice(sql.indexOf('FUNCTION public.spin_lucky_wheel'));

it('gives each gifted Free Fire ID the 572 sector once, on its next real spin', () => {
  for (const id of ['8373609856', '8364252285']) expect(sql).toContain(`('${id}', 572)`);
  expect(spin).toContain('g.ff_uid = my_uid AND g.claimed_at IS NULL FOR UPDATE');
  expect(spin).toContain("'wheel-gift:' || gift.ff_uid, gift.diamonds");
  expect(spin.indexOf("n < s.spun_at + interval '24 hours'")).toBeLessThan(spin.indexOf('FROM public.wheel_gifts'));
  expect(spin.indexOf("game_has_real_prizes('lucky-wheel') AND my_uid IS NOT NULL")).toBeLessThan(spin.indexOf('FROM public.wheel_gifts'));
});
it('keeps the gift list unreadable and unwritable for players', () => {
  expect(sql).not.toMatch(/GRANT (?:ALL|INSERT|UPDATE|DELETE)[^;]*wheel_gifts TO authenticated/);
  expect(sql).toContain("'superadmin'");
});
