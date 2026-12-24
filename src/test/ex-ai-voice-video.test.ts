import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findVoiceVideo, parseVoiceVideoArgs, reserveVoiceVideo } from '@/lib/ex-ai-voice-video.server';

const mocks = vi.hoisted(() => ({ allow: vi.fn() }));
vi.mock('@/lib/rate-limit.server', () => ({ allowAction: mocks.allow }));
// The owner's limits switch is on in these tests; its own behaviour is covered in ex-ai-limits.test.ts.
vi.mock('@/lib/ex-ai-limits.server', () => ({ allowUsage: mocks.allow }));
vi.mock('@/lib/ex-ai-credit.server', () => ({ aiCreditsPaused: vi.fn() }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateImage: vi.fn(), editImage: vi.fn() }));

describe('YouTube videos asked for during an EX AI voice conversation', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.stubEnv('LOVABLE_API_KEY', 'app'); vi.stubEnv('UDC_YOUTUBE_DATA_API_API_KEY', 'yt'); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('refuses an empty search before YouTube is asked', () => {
    expect(parseVoiceVideoArgs('nope')).toBeNull();
    expect(parseVoiceVideoArgs('{"query":"   "}')).toBeNull();
    expect(parseVoiceVideoArgs('{"query":"  Avatar   trailer "}')).toEqual({ query: 'Avatar trailer' });
  });

  it('limits spoken searches to 40 per player and day', async () => {
    mocks.allow.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await reserveVoiceVideo('player')).toBe(true);
    expect(await reserveVoiceVideo('player')).toBe(false);
    expect(mocks.allow).toHaveBeenCalledWith('ai-video:player', 40, 86400);
  });

  it('shows only a real search result with a valid video id, never an invented one', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [
      { id: { videoId: 'bad id' }, snippet: { title: 'Broken' } },
      { id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'Avatar — trailer', channelTitle: 'Studio' } },
    ] })));
    vi.stubGlobal('fetch', fetcher);
    expect(await findVoiceVideo('Avatar trailer')).toEqual({ videoId: 'dQw4w9WgXcQ', title: 'Avatar — trailer', channelTitle: 'Studio' });
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('videoEmbeddable=true');
  });

  it('reports nothing found or YouTube unavailable instead of showing a video', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [] }))));
    expect(await findVoiceVideo('zzzz')).toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 403 })));
    expect(await findVoiceVideo('zzzz')).toBe('unavailable');
    vi.stubEnv('UDC_YOUTUBE_DATA_API_API_KEY', '');
    expect(await findVoiceVideo('zzzz')).toBe('unavailable');
  });
});
