import { beforeEach, describe, expect, it, vi } from 'vitest';
import { announcesRelease, releaseAnnouncement } from '@/lib/apk-info';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.rpc } }));
import { announceRelease } from '@/lib/apk-release.server';

describe('announcing a published installer', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it('announces the first upload and any higher build, never a re-upload of the same build', () => {
    expect(announcesRelease(null, 12)).toBe(true);
    expect(announcesRelease(11, 12)).toBe(true);
    expect(announcesRelease(12, 12)).toBe(false);
  });
  it('names the version and sends players to the download page in both languages', () => {
    const text = releaseAnnouncement('2.1');
    expect(text.ro).toContain('2.1');
    expect(text.ru).toContain('2.1');
    expect(text.linkUrl).toBe('https://exgame.app/descarca');
    expect(Math.max(text.ro.length, text.ru.length)).toBeLessThanOrEqual(500);
    expect(text.linkLabel.length).toBeLessThanOrEqual(60);
  });
  it('queues one announcement to everyone as the publishing administrator', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ recipients: 61, queued: 7 }], error: null });
    expect(await announceRelease('11111111-1111-4111-8111-111111111111', '2.1')).toEqual({ recipients: 61, queued: 7 });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('send_global_announcement_with_link', expect.objectContaining({ _admin: '11111111-1111-4111-8111-111111111111', _link_url: 'https://exgame.app/descarca' }));
  });
  it('keeps the publish successful when the announcement cannot be queued', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    expect(await announceRelease('11111111-1111-4111-8111-111111111111', '2.1')).toBeNull();
  });
});
