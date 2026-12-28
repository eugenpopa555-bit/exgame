import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ paused: vi.fn(), generate: vi.fn(), get: vi.fn(), download: vi.fn(), upload: vi.fn(), rows: [] as Record<string, unknown>[], tick: 0 }));
vi.mock('@/lib/exai-account.server', () => ({ accountFromRequest: async () => ({ id: '11111111-1111-4111-8111-111111111111' }) }));
vi.mock('@/lib/ex-ai-credit.server', () => ({ aiCreditsPaused: m.paused }));
vi.mock('@/lib/ex-ai-limits.server', () => ({ allowUsage: async () => true }));
vi.mock('@lovable.dev/ai-gateway', () => { class GatewayError extends Error { outcome = 'failed'; ids?: { jobId?: string } } return { generateVideo: m.generate, getVideo: m.get, downloadVideo: m.download, streamResponse: vi.fn(), GatewayError, PaymentRequiredError: class extends GatewayError {}, RequestRejectedError: class extends GatewayError {} }; });
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from: () => {
    const filters: [string, unknown][] = [];
    const match = () => m.rows.filter((row) => filters.every(([key, value]) => row[key] === value));
    const read = { eq: (key: string, value: unknown) => { filters.push([key, value]); return read; }, in: () => read, limit: async () => ({ data: [] }), maybeSingle: async () => ({ data: match()[0] ?? null }) };
    return { select: () => read, update: (patch: Record<string, unknown>) => {
      const apply = () => { const row = match()[0]; if (row) Object.assign(row, patch, { updated_at: `t${++m.tick}` }); return { data: row ? { ...row } : null }; };
      const q = { eq: (key: string, value: unknown) => { filters.push([key, value]); return q; }, is: (key: string, value: unknown) => { filters.push([key, value]); return q; }, then: (done: (v: unknown) => unknown) => Promise.resolve(apply()).then(done), select: () => ({ maybeSingle: async () => { const row = match()[0]; if (!row) return { data: null }; Object.assign(row, patch, { updated_at: `t${++m.tick}` }); return { data: { ...row } }; } }) };
      return q;
    } };
  },
  storage: { from: () => ({ download: async () => ({ data: null, error: null }), upload: m.upload, createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ signedUrl: `https://files/${path}` })) }) }) },
} }));
import { accountFilmStatus } from '@/lib/exai-film.server';
const owner = '11111111-1111-4111-8111-111111111111', id = '22222222-2222-4222-8222-222222222222';
const call = async (extra: Record<string, unknown> = {}) => (await accountFilmStatus(new Request('https://exgame.app/api/ex-ai-account-film', { method: 'POST', body: JSON.stringify({ messageId: id, ...extra }) }))).json();
const film = (patch: Record<string, unknown> = {}) => ({ message_id: id, account_id: owner, title: 'Mira', bible: 'Cartoon. Mira, red hair.', scenes: ['one', 'two'], photos: [], total: 2, done: 0, state: 'running', step: 'idle', job_id: null, job_started_at: null, progress: 0, chain: true, reason: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...patch });
beforeEach(() => {
  vi.clearAllMocks(); m.rows.length = 0; m.tick = 0; m.paused.mockResolvedValue(false);
  m.generate.mockImplementation(async () => ({ id: `job-${m.generate.mock.calls.length}`, status: 'queued', progress: 0 }));
  m.upload.mockImplementation(async (_path: string, body: ReadableStream) => { await new Response(body).arrayBuffer(); return { error: null }; });
  m.download.mockImplementation(async () => ({ body: new Response(new Uint8Array([1, 2, 3])).body }));
});
describe('EX AI film: linked sequences, each paid once', () => {
  it('makes the sequences one after another, each with the same description, and finishes the film', async () => {
    m.rows.push(film());
    expect(await call()).toMatchObject({ state: 'running', done: 0 });
    expect(m.generate).toHaveBeenCalledTimes(1);
    m.get.mockResolvedValue({ status: 'in_progress', progress: 40 });
    expect(await call()).toMatchObject({ state: 'running', done: 0, progress: 40 });
    expect(m.generate).toHaveBeenCalledTimes(1);
    m.get.mockResolvedValue({ status: 'completed', progress: 100 });
    const one = await call();
    expect(one).toMatchObject({ state: 'running', done: 1 }); expect(one.urls).toEqual([`https://files/${owner}/film-${id}-00.mp4`]);
    await call({ known: 1 });
    expect(m.generate).toHaveBeenCalledTimes(2);
    const texts = m.generate.mock.calls.map((args) => (args[0] as { input: { text: string }[] }).input[0]!.text);
    expect(texts[0]).toContain('Cartoon. Mira, red hair.'); expect(texts[1]).toContain('Cartoon. Mira, red hair.');
    expect(texts[1]).toContain('The previous sequence was: one');
    const end = await call({ known: 1 });
    expect(end).toMatchObject({ state: 'completed', done: 2 }); expect(end.urls).toHaveLength(2);
    await call({ known: 2 });
    expect(m.generate).toHaveBeenCalledTimes(2);
  });
  it('never orders a sequence while another request is already ordering it', async () => {
    m.rows.push(film({ step: 'submitting' }));
    await call(); await call();
    expect(m.generate).not.toHaveBeenCalled();
  });
  it('stops paying when the owner pauses credits and when the person presses Stop', async () => {
    m.rows.push(film()); m.paused.mockResolvedValue(true);
    expect(await call()).toMatchObject({ state: 'failed', reason: 'credits' });
    expect(m.generate).not.toHaveBeenCalled();
    m.rows[0] = film({ done: 1 }); m.paused.mockResolvedValue(false);
    expect(await call({ action: 'stop' })).toMatchObject({ state: 'stopped', done: 1 });
    await call();
    expect(m.generate).not.toHaveBeenCalled();
  });
  it('continues a stopped film only on the person\'s own press, from the next sequence', async () => {
    m.rows.push(film({ state: 'stopped', done: 1 }));
    await call();
    expect(m.generate).not.toHaveBeenCalled();
    expect(await call({ action: 'resume' })).toMatchObject({ state: 'running', done: 1 });
    expect(m.generate).toHaveBeenCalledTimes(1);
    expect((m.generate.mock.calls[0]![0] as { input: { text: string }[] }).input[0]!.text).toContain('NOW SHOW: two');
  });
  it('keeps an unconfirmed order unrepeated until the person decides', async () => {
    m.rows.push(film()); m.generate.mockRejectedValue(new Error('network'));
    expect(await call()).toMatchObject({ state: 'unknown' });
    await call();
    expect(m.generate).toHaveBeenCalledTimes(1);
  });
  it('records the paid order when Stop arrives while it is being sent, and Continue does not order it again', async () => {
    m.rows.push(film());
    m.generate.mockImplementation(async () => { await call({ action: 'stop' }); return { id: 'job-paid', status: 'queued', progress: 0 }; });
    expect(await call()).toMatchObject({ state: 'stopped' });
    expect(m.rows[0]).toMatchObject({ job_id: 'job-paid', state: 'stopped' });
    m.get.mockResolvedValue({ status: 'in_progress', progress: 10 });
    expect(await call({ action: 'resume' })).toMatchObject({ state: 'running' });
    await call();
    expect(m.generate).toHaveBeenCalledTimes(1);
  });
  it('shows nothing of a film to another account', async () => {
    m.rows.push(film({ account_id: id }));
    expect(await call()).toMatchObject({ state: 'busy', total: 0 });
    expect(m.generate).not.toHaveBeenCalled();
  });
});
