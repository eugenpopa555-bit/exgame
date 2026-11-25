import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), lookup: vi.fn(), submit: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.rpc, from: mocks.from } }));
vi.mock('@/lib/ff.server', () => ({ lookupAccount: mocks.lookup }));
vi.mock('@/lib/nexus.server', () => ({ createNexusRewardOrder: mocks.submit }));
import { processGameRewards } from '@/lib/reward-delivery.server';

afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });
describe('Single-use prize delivery', () => {
  it('a failed owner read leaves a pending 110-diamond prize untouched and never submits it', async () => {
    let state = 'pending';
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    mocks.from.mockImplementation((table: string) => {
      let update: { status: string } | undefined;
      const result = () => {
        if (update) { state = update.status; return { data: null, error: null }; }
        if (table === 'game_reward_controls') return { data: { wheel_enabled: true }, error: null };
        if (table === 'profiles') return { data: null, error: new Error('temporary owner read failure') };
        return { data: [{ id: 'win-1', game: 'lucky-wheel', user_id: 'player-1', ff_uid: '12345678', ff_region: 'CIS', diamonds: 110 }], error: null };
      };
      const query = {
        select: () => query, eq: () => query, in: () => query, order: () => query, limit: () => query,
        update: (value: { status: string }) => { update = value; return query; },
        maybeSingle: async () => result(),
        then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
      };
      return query;
    });
    await processGameRewards('test-only');
    expect(state).toBe('pending');
    expect(mocks.lookup).not.toHaveBeenCalled();
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it('submits one 110-diamond prize once across simultaneous processors and later retries', async () => {
    let state = 'pending';
    const reward = { id: 'win-1', game: 'lucky-wheel', user_id: 'player-1', ff_uid: '12345678', ff_region: 'CIS', diamonds: 110 };
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === 'claim_game_reward_checks') return { data: [], error: null };
      if (name === 'nexus_take_request_slot') return { data: true, error: null };
      if (name === 'reserve_game_reward') {
        if (state !== 'pending') return { data: null, error: null };
        state = 'sending';
        return { data: 'lease-1', error: null };
      }
      throw new Error(`Unexpected RPC ${name}`);
    });
    mocks.from.mockImplementation((table: string) => {
      let update: { status: string } | undefined;
      const result = () => {
        if (update) { state = update.status; return { error: null }; }
        if (table === 'game_reward_controls') return { data: { wheel_enabled: true } };
        if (table === 'profiles') return { data: { ff_uid: reward.ff_uid, ff_region: 'CIS', banned: false } };
        return { data: state === 'pending' ? [reward] : [] };
      };
      const query = {
        select: () => query, eq: () => query, in: () => query, order: () => query, limit: () => query,
        update: (value: { status: string }) => { update = value; return query; },
        maybeSingle: async () => result(),
        then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
      };
      return query;
    });
    mocks.lookup.mockResolvedValue({ status: 'verified', data: { serverRegion: 'CIS' } });
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json({ id: 'free-fire:diamonds-cis:110', type: 'topup', price: 0.824 })));
    mocks.submit.mockResolvedValue({ id: 42, status: 'completed' });
    await Promise.all([processGameRewards('test-only'), processGameRewards('test-only')]);
    await processGameRewards('test-only');
    expect(mocks.submit).toHaveBeenCalledTimes(1);
    expect(mocks.submit).toHaveBeenCalledWith({ token: 'test-only', rewardId: 'win-1', product: 'free-fire:diamonds-cis:110', uid: '12345678', maxPrice: 0.824 });
    expect(state).toBe('delivered');
  });
});