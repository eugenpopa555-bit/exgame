import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ account: vi.fn(), paused: vi.fn(), usage: vi.fn(), generate: vi.fn(), get: vi.fn(), download: vi.fn(), insert: vi.fn(), update: vi.fn(), read: vi.fn(), signed: vi.fn(), upload: vi.fn(), remove: vi.fn(), eq: vi.fn() }));
vi.mock('@/lib/exai-account.server', () => ({ accountFromRequest: m.account }));
vi.mock('@/lib/ex-ai-credit.server', () => ({ aiCreditsPaused: m.paused }));
vi.mock('@/lib/ex-ai-limits.server', () => ({ allowUsage: m.usage }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateVideo: m.generate, getVideo: m.get, downloadVideo: m.download, GatewayError: class extends Error {} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from: () => ({ insert: m.insert, update: m.update, select: () => { const q = { eq: (...args: unknown[]) => { m.eq(...args); return q; }, in: () => q, maybeSingle: m.read }; return q; } }),
  storage: { from: () => ({ createSignedUrl: m.signed, upload: m.upload, remove: m.remove }) },
} }));
import { accountVideoStatus, startAccountVideo } from '@/lib/exai-video.server';
const owner = '11111111-1111-4111-8111-111111111111', id = '22222222-2222-4222-8222-222222222222';
const request = () => new Request('https://exgame.app/api/ex-ai-account-video', { method: 'POST', body: JSON.stringify({ messageId: id }) });
beforeEach(() => {
  vi.clearAllMocks(); m.account.mockResolvedValue({ id: owner }); m.paused.mockResolvedValue(false); m.usage.mockResolvedValue(true); m.insert.mockResolvedValue({ error: null });
  const q = { eq: () => q, then: (resolve: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve) }; m.update.mockReturnValue(q);
  m.generate.mockResolvedValue({ id: 'job-1', status: 'queued', progress: 0 });
  m.read.mockResolvedValue({ data: null });
});
describe('EX AI durable video jobs', () => {
  it('submits one 5-second clip from an explicit prompt', async () => {
    await startAccountVideo(owner, id, 'Crystal dragon');
    expect(m.generate).toHaveBeenCalledTimes(1);
    expect(m.generate).toHaveBeenCalledWith({ model: 'google/gemini-omni-1.2-flash', input: 'Crystal dragon', response_format: { type: 'video', duration: '5s', resolution: '360p', aspect_ratio: '16:9' } });
    expect(m.usage).toHaveBeenCalledWith(`exai-account-video:${owner}`, 2, 86400);
  });
  it('does not spend when another tab or an active clip already holds the claim', async () => {
    m.insert.mockResolvedValue({ error: { code: '23505' } });
    await startAccountVideo(owner, id, 'Crystal dragon');
    expect(m.generate).not.toHaveBeenCalled();
  });
  it('reconciles a completed earlier clip before allowing a new prompt, without regenerating the old one', async () => {
    m.insert.mockResolvedValueOnce({ error: { code: '23505' } }).mockResolvedValueOnce({ error: null });
    m.read.mockResolvedValue({ data: { message_id: 'old', job_id: 'old-job', created_at: new Date().toISOString(), updated_at: 'time' } });
    m.get.mockResolvedValue({ status: 'completed', progress: 100 });
    await startAccountVideo(owner, id, 'A new scene');
    expect(m.get).toHaveBeenCalledWith('old-job'); expect(m.generate).toHaveBeenCalledTimes(1);
  });
  it('expires an unresolved claim after the provider lifetime instead of permanently blocking the account', async () => {
    m.insert.mockResolvedValueOnce({ error: { code: '23505' } }).mockResolvedValueOnce({ error: null });
    m.read.mockResolvedValue({ data: { message_id: 'old', job_id: null, created_at: new Date(Date.now() - 49 * 3600000).toISOString(), updated_at: 'time' } });
    await startAccountVideo(owner, id, 'A new scene');
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ state: 'failed' })); expect(m.generate).toHaveBeenCalledTimes(1);
  });
  it('respects the credit pause and does not consume a daily allowance while paused', async () => {
    m.paused.mockResolvedValue(true); await startAccountVideo(owner, id, 'Crystal dragon');
    expect(m.generate).not.toHaveBeenCalled(); expect(m.usage).not.toHaveBeenCalled();
  });
  it('does not submit when the switched-on daily allowance refuses', async () => {
    m.usage.mockResolvedValue(false); await startAccountVideo(owner, id, 'Crystal dragon');
    expect(m.generate).not.toHaveBeenCalled();
  });
  it('keeps an ambiguous submission claimed without resending', async () => {
    m.generate.mockRejectedValue(new Error('network')); await startAccountVideo(owner, id, 'Crystal dragon');
    expect(m.generate).toHaveBeenCalledTimes(1);
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ state: 'unknown' }));
  });
  it('rejects signed-out status requests before storage or provider access', async () => {
    m.account.mockResolvedValue(null); expect((await accountVideoStatus(request())).status).toBe(401);
    expect(m.get).not.toHaveBeenCalled(); expect(m.generate).not.toHaveBeenCalled();
  });
  it('scopes every status read to the caller and never generates a missing job', async () => {
    expect(await (await accountVideoStatus(request())).json()).toEqual({ state: 'busy', progress: 0 });
    expect(m.eq).toHaveBeenCalledWith('account_id', owner); expect(m.generate).not.toHaveBeenCalled();
  });
  it('replays a saved clip without any provider call or new charge', async () => {
    m.read.mockResolvedValue({ data: { path: `${owner}/video-${id}.mp4` } }); m.signed.mockResolvedValue({ data: { signedUrl: 'https://example.test/private.mp4' } });
    expect(await (await accountVideoStatus(request())).json()).toEqual({ state: 'completed', progress: 100, url: 'https://example.test/private.mp4' });
    expect(m.generate).not.toHaveBeenCalled(); expect(m.get).not.toHaveBeenCalled(); expect(m.download).not.toHaveBeenCalled();
  });
});
