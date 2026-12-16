import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { WHEEL_GIFT_PRIZES, filterWheelPlayers } from '@/lib/wheel-admin';

const sql = readFileSync('drizzle/migrations/0125_admin_wheel_reset_and_chosen_prizes.sql', 'utf8');
const giftSql = readFileSync('drizzle/migrations/0194_wheel_gift_500.sql', 'utf8');
const part = (name: string) => { const a = sql.indexOf(`FUNCTION public.${name}(`); return sql.slice(a, sql.indexOf('END $function$', a)); };
const giftPart = (name: string) => { const a = giftSql.indexOf(`FUNCTION public.${name}(`); return giftSql.slice(a, giftSql.indexOf('END $function$', a)); };

it('lets only a non-banned superadmin, through the server, reset spins or choose prizes', () => {
  for (const fn of ['admin_wheel_reset', 'admin_wheel_gift']) {
    expect(part(fn)).toContain("NOT public.has_role(_admin,'superadmin')");
    expect(sql).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated`));
  }
});
it('reset clears only the waiting time, for everyone or one player, and announces it when asked', () => {
  const reset = part('admin_wheel_reset');
  expect(reset).toContain("(_target IS NULL OR user_id = _target)");
  expect(reset).not.toMatch(/DELETE FROM public\.lucky_wheel_spins/);
  expect(reset).toContain('send_global_announcement_with_link(ro, ru, _event, _admin)');
  expect(reset).toContain('WHERE d.user_id=_target');
});
it('accepts only prepared 110, exact-500 and 572 prizes, and a repeated gift is recorded again', () => {
  expect([...WHEEL_GIFT_PRIZES]).toEqual([110, 500, 572]);
  expect(giftPart('admin_wheel_gift')).toContain('_diamonds NOT IN (0,110,500,572)');
  expect(giftPart('admin_wheel_gift')).toContain('claimed_by=NULL, claimed_at=NULL');
  expect(part('spin_lucky_wheel')).toContain("floor(extract(epoch FROM gift.created_at))");
});
it('finds a player by ID or by name', () => {
  const all = [{ id: 'a', ff_uid: '5232208353', ff_nickname: '|ddddddd' }, { id: 'b', ff_uid: '111', ff_nickname: 'Ana' }];
  expect(filterWheelPlayers(all, '52322').map(p => p.id)).toEqual(['a']);
  expect(filterWheelPlayers(all, 'ANA').map(p => p.id)).toEqual(['b']);
  expect(filterWheelPlayers(all, '')).toHaveLength(2);
});
