import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rows: new Map<string, { data: unknown; error: Error | null }>(), rpc: vi.fn(), update: vi.fn(), lookup: vi.fn(), fetch: vi.fn() }));
function from(table: string) {
  let writing = false;
  const result = () => writing ? { data: null, error: null } : mocks.rows.get(table) ?? { data: null, error: null };
  const q = {
    select: () => q, eq: () => q, in: () => q, not: () => q, order: () => q, limit: () => q,
    update: (value: unknown) => { writing = true; mocks.update(table, value); return q; },
    single: async () => result(), maybeSingle: async () => result(),
    then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
  };
  return q;
}
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: (table: string) => from(table), rpc: (...args: unknown[]) => mocks.rpc(...args) } }));
vi.mock('@/lib/ff.server', () => ({ lookupAccount: mocks.lookup, lookupGuild: mocks.lookup }));
vi.mock('@/lib/phone-delivery', () => ({
  deliverPhoneBatch: async (items: unknown[], send: (item: unknown) => Promise<void>) => { for (const item of items) await send(item); },
  phoneMessage: vi.fn(), callSignature: vi.fn(),
}));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  const builder = {
    middleware: () => builder, validator: () => builder,
    handler: (handler: (args: unknown) => unknown) => () => handler({ context: { userId: 'caller-1', supabase: { from } }, data: {} }),
  };
  return builder;
} }));
import { runPhonePush } from '@/lib/phone-push.server';
import { syncGameClan } from '@/lib/clan-sync.server';
import { getMusicPlaylist } from '@/lib/music.functions';
import { Route as webhookRoute } from '@/routes/api/public/xsolla/webhook';
beforeEach(() => {
  mocks.rows.clear(); mocks.rpc.mockReset(); mocks.update.mockReset(); mocks.lookup.mockReset(); mocks.fetch.mockReset();
  vi.stubEnv('LOVABLE_API_KEY', 'test-only'); vi.stubEnv('FIREBASE_MESSAGING_API_KEY', 'test-only');
  vi.stubEnv('XSOLLA_WEBHOOK_SECRET', 'test-only'); vi.stubGlobal('fetch', mocks.fetch);
  vi.stubEnv('UDC_YOUTUBE_DATA_API_API_KEY', 'test-only');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('a configured playlist provider failure is not saved as an empty playlist', async () => {
  mocks.rows.set('music_playlist', { data: { playlist_id: 'PLtest' }, error: null });
  mocks.fetch.mockResolvedValue(new Response(null, { status: 503 }));
  await expect(getMusicPlaylist()).rejects.toThrow('Playlist temporarily unavailable');
});
it('failed video details do not publish unchecked playlist candidates', async () => {
  mocks.rows.set('music_playlist', { data: { playlist_id: 'PLtest' }, error: null });
  mocks.fetch.mockResolvedValueOnce(Response.json({ items: [{ snippet: { title: 'Test song' }, contentDetails: { videoId: 'abcdefghijk' } }] })).mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(getMusicPlaylist()).rejects.toThrow('Playlist details temporarily unavailable');
});

for (const failingTable of ['voice_calls', 'profiles']) {
  it(`a failed ${failingTable} call read cannot send a push or mark it sent`, async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({ data: name === 'claim_phone_push' ? [{ id: 'push-1', lease_id: 'lease-1', kind: 'call', attempts: 1 }] : true, error: null }));
    mocks.rows.set('push_deliveries', { data: { voice_call_id: 'call-1', user_id: 'caller-1' }, error: null });
    mocks.rows.set('voice_calls', { data: { media_kind: 'audio', caller_id: 'caller-1' }, error: null });
    mocks.rows.set('profiles', { data: { ff_nickname: 'Verified player' }, error: null });
    mocks.rows.set(failingTable, { data: null, error: new Error('temporary detail read failure') });
    expect(await runPhonePush()).toEqual({ sent: 0 });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith('push_deliveries', expect.objectContaining({ status: 'pending' }));
    expect(mocks.update).not.toHaveBeenCalledWith('push_deliveries', expect.objectContaining({ status: 'sent' }));
  });
}
it('a failed clan member read does not change previously verified clan data or call the game provider', async () => {
  mocks.rows.set('clans', { data: { id: 'clan-1', guild_id: 'guild-1', region: 'EU', captain_id: null, api_status: 'verified', api_checked_at: null, points: 120 }, error: null });
  mocks.rows.set('profiles', { data: null, error: new Error('temporary membership read failure') });
  await expect(syncGameClan('clan-1', true)).rejects.toThrow('Clan members unavailable');
  expect(mocks.lookup).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
});
it('a failed signed payment user-validation read responds with a temporary server error, not an invalid user', async () => {
  mocks.rows.set('profiles', { data: null, error: new Error('temporary validation read failure') });
  const body = JSON.stringify({ notification_type: 'user_validation', user: { id: '11111111-1111-4111-8111-111111111111' } });
  const request = new Request('https://example.test/api/public/xsolla/webhook', { method: 'POST', body, headers: { authorization: `Signature ${createHash('sha1').update(body + 'test-only').digest('hex')}` } });
  const route = webhookRoute as unknown as { options: { server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } } } };
  const response = await route.options.server.handlers.POST({ request });
  expect(response.status).toBe(500); expect(await response.json()).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'INTERNAL_ERROR' } });
  expect(mocks.update).not.toHaveBeenCalled();
});