import { QueryClient } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ results: new Map<string, { data: unknown; error: Error | null }>(), rpc: vi.fn() }));
vi.mock('@/lib/exg.functions', () => ({ getServerTime: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: mocks.rpc,
  from: (table: string) => {
    const result = () => mocks.results.get(table) ?? { data: null, error: null };
    const query = {
      select: () => query, eq: () => query, neq: () => query, order: () => query, in: () => query, limit: () => query,
      maybeSingle: async () => result(),
      then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return query;
  },
} }));
import { readCurrentRound, readRankedClans, readSettings, readWinners } from '@/lib/data';
import { readKwRoom, readKwRoomAccess, readKwSpectators } from '@/lib/kw-room-data';
beforeEach(() => { mocks.results.clear(); mocks.rpc.mockReset(); });

for (const [table, read, saved] of [
  ['rounds', readCurrentRound, { id: 'confirmed-round' }],
  ['clans', readRankedClans, [{ id: 'confirmed-clan', points: 120 }]],
  ['winners', readWinners, [{ id: 'delivered-winner', status: 'delivered' }]],
  ['site_settings', readSettings, { id: 1, season: 'winter' }],
] as const) {
  it(`${table} retains the last successful cache instead of saving an empty result after a read failure`, async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const key = ['read-recovery', table];
    mocks.results.set(table, { data: saved, error: null });
    await client.fetchQuery({ queryKey: key, queryFn: read as () => Promise<unknown> });
    const failure = new Error('temporary database failure');
    mocks.results.set(table, { data: null, error: failure });
    await expect(client.fetchQuery({ queryKey: key, queryFn: read as () => Promise<unknown> })).rejects.toBe(failure);
    expect(client.getQueryData(key)).toEqual(saved);
    client.clear();
  });
}

it('a genuinely absent current round still returns null after a successful read', async () => {
  mocks.results.set('rounds', { data: null, error: null });
  expect(await readCurrentRound()).toBeNull();
});

it('a failed KW room read does not masquerade as a closed room', async () => {
  mocks.results.set('clan_wars', { data: null, error: new Error('temporary failure') });
  await expect(readKwRoom('room-1')).rejects.toThrow('temporary failure');
});
it('a failed KW clan projection does not replace both known teams with null', async () => {
  mocks.results.set('clan_wars', { data: { id: 'room-1', from_clan_id: 'clan-1', to_clan_id: 'clan-2' }, error: null });
  mocks.results.set('clans', { data: null, error: new Error('temporary clan failure') });
  await expect(readKwRoom('room-1')).rejects.toThrow('temporary clan failure');
});
it('a failed KW access check is an error, not a confirmed refusal', async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: new Error('temporary access failure') });
  await expect(readKwRoomAccess('room-1', 'caller-1')).rejects.toThrow('temporary access failure');
});
it('signed-out callers still receive no KW access and send no access RPC', async () => {
  expect(await readKwRoomAccess('room-1', null)).toBe(false);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it('a failed spectator read cannot replace the confirmed list with an empty list', async () => {
  mocks.results.set('kw_participants', { data: null, error: new Error('temporary spectators failure') });
  await expect(readKwSpectators('room-1')).rejects.toThrow('temporary spectators failure');
});