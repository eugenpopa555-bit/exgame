import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rows: new Map<string, { data: unknown; error: Error | null; count?: number | null }>(), rpc: vi.fn(), insert: vi.fn(), lookup: vi.fn(), sign: vi.fn(), fetch: vi.fn() }));
function from(table: string) {
  const result = () => mocks.rows.get(table) ?? { data: [], error: null };
  const q = { select: () => q, eq: () => q, in: () => q, is: () => q, not: () => q, gt: () => q, or: () => q, ilike: () => q, order: () => q, limit: () => q,
    insert: (value: unknown) => { mocks.insert(table, value); return q; }, single: async () => result(), maybeSingle: async () => result(),
    then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve) };
  return q;
}
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from, storage: { from: () => ({ createSignedUrls: mocks.sign }) } } }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/ff.server', () => ({ lookupAccount: mocks.lookup, lookupProfile: mocks.lookup }));
vi.mock('@/lib/clan-sync.server', () => ({ refreshAffiliationBatch: vi.fn(), refreshGameAccount: vi.fn(), saveGameAccount: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = { middleware: () => builder, validator: () => builder, handler: (handler: (args: unknown) => unknown) => (args?: { data?: unknown }) => handler({ context: { userId: 'caller', supabase: { from, rpc: mocks.rpc } }, data: args?.data ?? {} }) };
  return builder;
} }));
import { listWheelWinners, listExPlayers, getPlayer, playerSearchMeta, ffProfile } from '@/lib/players.functions';
import { signMedia } from '@/lib/media.functions';
import { readLikedSocial } from '@/lib/social.functions';
import { createXsollaCheckout } from '@/lib/xsolla.functions';
beforeEach(() => { mocks.rows.clear(); mocks.insert.mockReset(); mocks.lookup.mockReset(); mocks.sign.mockReset(); mocks.rpc.mockReset(); mocks.fetch.mockReset(); vi.stubGlobal('fetch', mocks.fetch); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
for (const table of ['profiles', 'clan_members']) it(`failed ${table} identity projection cannot replace real winners with an empty successful result`, async () => {
  mocks.rows.set('game_prizes', { data: [{ id: 'prize', user_id: 'player', game: 'lucky-wheel', diamonds: 110, created_at: '2026-11-25T00:00:00Z' }], error: null });
  mocks.rows.set(table, { data: null, error: new Error('identity temporarily unavailable') });
  await expect(listWheelWinners()).rejects.toThrow('identity temporarily unavailable');
});
it('failed player-list reads are not a confirmed empty community', async () => {
  mocks.rows.set('profiles', { data: null, error: new Error('players unavailable') });
  await expect(listExPlayers()).rejects.toThrow('players unavailable');
});
it('failed friendship reads do not falsely report that a known player has no relationship', async () => {
  mocks.rows.set('friendships', { data: null, error: new Error('friendship unavailable') });
  await expect(getPlayer({ data: { id: '11111111-1111-4111-8111-111111111111' } })).rejects.toThrow('friendship unavailable');
  await expect(playerSearchMeta({ data: { ids: ['11111111-1111-4111-8111-111111111111'] } })).rejects.toThrow('friendship unavailable');
});
it('failed profile identity reads do not become a successful unavailable profile or call the game provider', async () => {
  mocks.rows.set('profiles', { data: null, error: new Error('identity unavailable') });
  await expect(ffProfile({ data: { userId: '11111111-1111-4111-8111-111111111111' } })).rejects.toThrow('identity unavailable');
  expect(mocks.lookup).not.toHaveBeenCalled();
});
it('failed per-post reads cannot silently remove liked posts', async () => {
  mocks.rows.set('social_interactions', { data: [{ item_id: 'post' }], error: null });
  mocks.rpc.mockResolvedValue({ data: null, error: new Error('post unavailable') });
  await expect(readLikedSocial()).rejects.toThrow('Conținut indisponibil');
});
const path = '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg';
it('failed media-reference checks neither grant a URL nor become a successful missing image', async () => {
  mocks.rows.set('profiles', { data: null, error: new Error('reference unavailable') });
  await expect(signMedia({ data: { bucket: 'avatars', paths: [path] } })).rejects.toThrow('Media temporarily unavailable');
  expect(mocks.sign).not.toHaveBeenCalled();
});
it('an unused photo path remains unsigned after a successful reference check', async () => {
  await expect(signMedia({ data: { bucket: 'avatars', paths: [path] } })).resolves.toEqual({});
  expect(mocks.sign).not.toHaveBeenCalled();
});
it('failed storage signing does not become an empty successful URL mapping', async () => {
  mocks.rows.set('profiles', { data: [{ avatar_url: path }], error: null });
  mocks.sign.mockResolvedValue({ data: null, error: new Error('signer unavailable') });
  await expect(signMedia({ data: { bucket: 'avatars', paths: [path] } })).rejects.toThrow('Media temporarily unavailable');
});
it('failed verified payment history cannot authorize a first-purchase price or create an order', async () => {
  vi.stubEnv('XSOLLA_PROJECT_ID', '1'); vi.stubEnv('XSOLLA_MERCHANT_ID', '1'); vi.stubEnv('XSOLLA_API_KEY', 'test-only'); vi.stubEnv('XSOLLA_MODE', 'sandbox');
  mocks.rows.set('shop_products', { data: { id: 'product', active: true, price_usd: 1, diamonds: 110 }, error: null });
  mocks.rows.set('xsolla_orders', { data: null, count: null, error: new Error('history unavailable') });
  await expect(createXsollaCheckout({ data: { productId: '11111111-1111-4111-8111-111111111111', recipientUid: '123456789', returnUrl: 'https://example.test/shop' } })).rejects.toThrow('Istoricul plăților');
  expect(mocks.insert).not.toHaveBeenCalled(); expect(mocks.fetch).not.toHaveBeenCalled();
});