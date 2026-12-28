import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ account: vi.fn(), film: vi.fn(), video: vi.fn(), rows: [] as Record<string, unknown>[], saved: [] as Record<string, unknown>[], eq: vi.fn(), chat: true }));
vi.mock('@/lib/exai-account.server', () => ({ accountFromRequest: m.account }));
vi.mock('@/lib/ex-ai-credit.server', () => ({ aiCreditsPaused: async () => false }));
vi.mock('@/lib/ex-ai-limits.server', () => ({ allowUsage: async () => true }));
vi.mock('@/lib/exai-film.server', () => ({ startAccountFilm: m.film }));
vi.mock('@/lib/exai-video.server', () => ({ startAccountVideo: m.video }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from: (table: string) => {
    const q = { select: () => q, eq: (key: string, value: unknown) => { m.eq(table, key, value); return q; }, order: () => q, limit: async () => ({ data: [...m.rows].reverse() }), maybeSingle: async () => ({ data: m.chat ? { id: 'chat', title: 'Dragon' } : null }), update: () => q,
      insert: (row: Record<string, unknown>) => { m.saved.push(row); return q; }, single: async () => ({ data: { id: `message-${m.saved.length}` } }), then: (done: (value: unknown) => unknown) => Promise.resolve({ data: null }).then(done) };
    return q;
  },
} }));
import { accountChatStream } from '@/lib/exai-account-chat.server';
import { filmDurationQuestion } from '@/lib/ex-film';
import type { AccountChatInput } from '@/lib/exai-account';
const owner = '11111111-1111-4111-8111-111111111111';
const photo = { kind: 'image' as const, path: `${owner}/dragon.jpg`, name: 'dragon.jpg', mime: 'image/jpeg' };
const call = (text: string, extra: Partial<AccountChatInput> = {}) => accountChatStream({ chatId: 'chat', text, lang: 'ro', attachments: [], mode: 'video', web: false, ...extra }, new Request('https://exgame.app/api/ex-ai-account-chat'));
beforeEach(() => { vi.clearAllMocks(); m.rows.length = 0; m.saved.length = 0; m.chat = true; m.account.mockResolvedValue({ id: owner }); });
describe('Duration choice before paid film generation', () => {
  it('saves an in-chat question without starting any generation when duration is missing', async () => {
    expect((await call('Un dragon zboară', { attachments: [photo] })).status).toBe(200);
    expect(m.saved.at(-1)?.['body']).toBe(filmDurationQuestion('ro'));
    expect(m.film).not.toHaveBeenCalled(); expect(m.video).not.toHaveBeenCalled();
  });
  it('skips the question when duration is already written', async () => {
    await call('Un dragon zboară, 3 minute');
    expect(m.film).toHaveBeenCalledWith(owner, 'message-2', 'Un dragon zboară, 3 minute', [], 180, 'ro');
    expect(m.saved.at(-1)?.['body']).toMatch(/^:::exai-film\n/);
  });
  it('uses the saved story and its own photos after selection, even in general mode', async () => {
    m.rows.push({ role: 'user', body: 'Un dragon zboară', attachments: [photo] }, { role: 'assistant', body: filmDurationQuestion('ro'), attachments: [] });
    await call('2 minute', { mode: 'general' });
    expect(m.film).toHaveBeenCalledWith(owner, 'message-2', 'Un dragon zboară\n2 minute', [photo], 120, 'ro');
    expect(m.eq).toHaveBeenCalledWith('exai_chats', 'account_id', owner);
  });
  it('keeps explicitly requested five-second videos available without asking again', async () => {
    await call('Un dragon, 5 secunde');
    expect(m.video).toHaveBeenCalledTimes(1); expect(m.film).not.toHaveBeenCalled();
  });
  it('does not generate or read a story from another account', async () => {
    m.chat = false;
    expect((await call('2 minute')).status).toBe(404);
    expect(m.saved).toEqual([]); expect(m.film).not.toHaveBeenCalled();
  });
});