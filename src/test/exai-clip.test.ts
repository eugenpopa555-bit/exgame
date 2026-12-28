import { afterEach, describe, expect, it, vi } from 'vitest';
import { clipFileKind, clipLink, sharedInput } from '@/lib/exai-clip';

vi.mock('@/lib/ex-ai-limits.server', () => ({ allowUsage: vi.fn(async () => true) }));
import { allowUsage } from '@/lib/ex-ai-limits.server';
import { prepareClip } from '@/lib/exai-clip.server';

describe('video links in the EX AI chat', () => {
  it('watches YouTube links directly, in every address form', () => {
    for (const url of ['https://youtu.be/jNQXAC9IVRw?si=x', 'https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3', 'https://m.youtube.com/shorts/jNQXAC9IVRw', 'vezi https://youtube.com/live/jNQXAC9IVRw.'])
      expect(clipLink(url)).toEqual({ platform: 'YouTube', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', watchable: true });
  });
  it('names TikTok, Instagram, Facebook and X links as not accessible by link', () => {
    expect(clipLink('uite https://vm.tiktok.com/ZMabc/ ce e?')).toMatchObject({ platform: 'TikTok', watchable: false });
    expect(clipLink('https://www.instagram.com/reel/Cabc123/?igsh=1')).toMatchObject({ platform: 'Instagram', watchable: false });
    expect(clipLink('https://fb.watch/abc/')).toMatchObject({ platform: 'Facebook', watchable: false });
    expect(clipLink('https://www.facebook.com/share/r/abc/')).toMatchObject({ platform: 'Facebook', watchable: false });
    expect(clipLink('https://x.com/user/status/123')).toMatchObject({ platform: 'X', watchable: false });
  });
  it('ignores ordinary pages and profiles', () => {
    for (const text of ['https://example.com/video.mp4', 'https://www.instagram.com/someone/', 'https://www.youtube.com/@channel', 'https://youtube.com.evil.io/watch?v=jNQXAC9IVRw', 'fără link']) expect(clipLink(text)).toBeNull();
  });
  it('accepts a video only by its bytes', () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypisom'), 0, 0]);
    const mov = new Uint8Array([0, 0, 0, 20, ...new TextEncoder().encode('ftypqt  '), 0, 0]);
    const m4a = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypM4A '), 0, 0]);
    expect(clipFileKind(mp4)).toEqual({ ext: 'mp4', mime: 'video/mp4' });
    expect(clipFileKind(mov)).toEqual({ ext: 'mov', mime: 'video/quicktime' });
    expect(clipFileKind(m4a)).toBeNull();
    expect(clipFileKind(new TextEncoder().encode('<html><script>'))).toBeNull();
  });
  it('takes a shared file only from the app\'s own share address', () => {
    expect(sharedInput({ text: ' https://vm.tiktok.com/x ' })).toEqual({ text: 'https://vm.tiktok.com/x', file: null });
    expect(sharedInput({ file: { url: `https://exai.share.local/${'a'.repeat(32)}`, name: 'a/b.mp4' } })).toEqual({ text: '', file: { url: `https://exai.share.local/${'a'.repeat(32)}`, name: 'ab.mp4' } });
    expect(sharedInput({ file: { url: 'https://evil.example/x.mp4', name: 'x' } })).toBeNull();
    expect(sharedInput({ text: '' })).toBeNull();
  });
});

describe('what the model may watch', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.mocked(allowUsage).mockReset().mockResolvedValue(true); });
  const send = vi.fn();
  it('passes a YouTube link to Gemini and allows a web check', async () => {
    const media = await prepareClip('u1', 'ce e aici https://youtu.be/jNQXAC9IVRw', [], [], 'ro', send);
    expect(media?.parts).toEqual([{ fileData: { fileUri: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' } }]);
    expect(media?.ground).toBe(true);
    expect(send).toHaveBeenCalledWith({ t: 'stage', stage: 'watch' });
  });
  it('never downloads a TikTok clip: no video part, and the model is told it has not seen it', async () => {
    const fetched = vi.fn(async (_url: string) => new Response(JSON.stringify({ title: 'Paste rapide', author_name: 'chef' }), { status: 200 }));
    vi.stubGlobal('fetch', fetched);
    const media = await prepareClip('u1', 'https://www.tiktok.com/@chef/video/123', [], [], 'ro', send);
    expect(media?.parts).toEqual([]);
    expect(media?.note).toContain('NU ai văzut');
    expect(media?.note).toContain('Paste rapide');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(String(fetched.mock.calls[0]?.[0])).toMatch(/^https:\/\/www\.tiktok\.com\/oembed\?url=/);
    expect(allowUsage).not.toHaveBeenCalled();
  });
  it('over the daily cap a new clip is not watched and a follow-up is skipped', async () => {
    vi.mocked(allowUsage).mockResolvedValue(false);
    const fresh = await prepareClip('u1', 'https://youtu.be/jNQXAC9IVRw', [], [], 'ro', send);
    expect(fresh?.parts).toEqual([]);
    expect(fresh?.note).toContain('limita zilnică');
    expect(await prepareClip('u1', 'tradu', [], [{ role: 'user', body: 'https://youtu.be/jNQXAC9IVRw', attachments: [] }, { role: 'assistant', body: 'ok', attachments: [] }], 'ro', send)).toBeNull();
  });
  it('re-attaches the clip from the last exchange for a follow-up, but not an old one', async () => {
    const old = [{ role: 'user', body: 'https://youtu.be/jNQXAC9IVRw', attachments: [] }, { role: 'assistant', body: 'ok', attachments: [] }];
    expect((await prepareClip('u1', 'tradu ce spun', [], old, 'ro', send))?.parts).toHaveLength(1);
    const far = [...old, { role: 'user', body: 'a', attachments: [] }, { role: 'assistant', body: 'b', attachments: [] }, { role: 'user', body: 'c', attachments: [] }, { role: 'assistant', body: 'd', attachments: [] }];
    expect(await prepareClip('u1', 'salut', [], far, 'ro', send)).toBeNull();
  });
});
