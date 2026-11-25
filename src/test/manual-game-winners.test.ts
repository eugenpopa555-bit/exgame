import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (fn: unknown) => fn };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/ff.server', () => ({ lookupProfile: vi.fn(), lookupAccount: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from } }));
import { listWheelWinners } from '@/lib/players.functions';
import { getMyGameRewards } from '@/lib/game-rewards.functions';

const prize = { id: 'existing-prize', user_id: 'winner', game: 'diamond-racing', diamonds: 106, created_at: '2026-11-19T10:57:38Z', status: 'pending' };
beforeEach(() => {
  mocks.from.mockReset();
  mocks.from.mockImplementation((table: string) => {
    const data = table === 'game_prizes' ? [prize] : table === 'profiles' ? [{ id: 'winner', ff_uid: '7617180887', ff_nickname: 'RMD ITACHI', banned: false }] : [];
    const q = { select: () => q, gt: () => q, eq: () => q, is: () => q, order: () => q, limit: () => q, in: () => q, then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve) };
    return q;
  });
});
it('shows the recorded 106-diamond racing win before manual delivery', async () => {
  const call = listWheelWinners as unknown as () => Promise<{ winners: { diamonds: number; game: string; player: { uid: string } }[] }>;
  const result = await call();
  expect(result.winners).toHaveLength(1);
  expect(result.winners[0]).toMatchObject({ diamonds: 106, game: 'diamond-race', player: { uid: '7617180887' } });
  expect(mocks.from).not.toHaveBeenCalledWith('lucky_wheel_spins');
});
it('reads caller-owned pending manual prizes instead of supplier orders', async () => {
  const call = getMyGameRewards as unknown as (args: unknown) => Promise<unknown>;
  expect(await call({ context: { userId: 'winner', supabase: { from: mocks.from } } })).toEqual([prize]);
  expect(mocks.from).toHaveBeenCalledWith('game_prizes');
  expect(mocks.from).not.toHaveBeenCalledWith('game_reward_orders');
});