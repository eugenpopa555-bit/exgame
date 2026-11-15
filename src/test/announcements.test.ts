import { beforeEach, describe, expect, it, vi } from 'vitest';
import { announcementBody, announcementInput, announcementLink } from '@/lib/announcements';

const mocks = vi.hoisted(() => ({ role: vi.fn(), send: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => {
  let validate = (input: unknown) => input;
  const builder = {
    middleware: () => builder,
    inputValidator: (fn: typeof validate) => { validate = fn; return builder; },
    handler: (fn: (value: unknown) => unknown) => (input: { data: unknown }) => fn({ data: validate(input.data), context: { userId: '11111111-1111-4111-8111-111111111111', supabase: { rpc: mocks.role } } }),
  };
  return builder;
} }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.send } }));
import { sendGlobalPhoneNotification } from '@/lib/push.functions';

describe('global announcements', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role.mockResolvedValue({ data: true });
    mocks.send.mockResolvedValue({ data: [{ recipients: 8, queued: 0 }], error: null });
  });
  it('rejects sending by a player without the superadmin role', async () => {
    mocks.role.mockResolvedValue({ data: false });
    await expect(sendGlobalPhoneNotification({ data: { ro: 'Anunț', ru: '' } })).rejects.toThrow('Forbidden');
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it('delivers to the player inbox even when no phone is registered', async () => {
    expect(await sendGlobalPhoneNotification({ data: { ro: 'Anunț', ru: '' } })).toEqual({ recipients: 8, queued: 0 });
    expect(mocks.send).toHaveBeenCalledWith('send_global_announcement_with_link', expect.objectContaining({ _admin: '11111111-1111-4111-8111-111111111111', _ro: 'Anunț', _ru: '' }));
  });
  it('does not report success when delivery fails', async () => {
    mocks.send.mockResolvedValue({ data: null, error: { message: 'failed' } });
    await expect(sendGlobalPhoneNotification({ data: { ro: 'Anunț', ru: '' } })).rejects.toThrow('Notification could not be queued');
  });
  it('rejects blank announcements', () => {
    expect(announcementInput.safeParse({ ro: ' ', ru: '' }).success).toBe(false);
  });
  it('sends the selected photo together with the announcement', async () => {
    const imagePath = 'announcements/11111111-1111-4111-8111-111111111111.webp';
    await sendGlobalPhoneNotification({ data: { ro: 'Anunț cu poză', ru: '', imagePath } });
    expect(mocks.send).toHaveBeenCalledWith('send_global_announcement_with_link', expect.objectContaining({ _image: imagePath, _ro: 'Anunț cu poză' }));
  });
  it('rejects external URLs and unrelated private image paths', () => {
    for (const imagePath of ['https://example.com/photo.webp', 'avatars/private.webp']) {
      expect(announcementInput.safeParse({ ro: 'Anunț', ru: '', imagePath }).success).toBe(false);
    }
  });
  it('shows the available language when the other translation is absent', () => {
    expect(announcementBody({ body_ro: 'Anunț', body_ru: '' }, 'ru')).toBe('Anunț');
    expect(announcementBody({ body_ro: '', body_ru: 'Объявление' }, 'ro')).toBe('Объявление');
  });
  it.each(['https://www.tiktok.com/@exgaming', 'https://youtube.com/@exgaming', 'https://instagram.com/exgaming', 'https://t.me/exgaming', 'https://example.org/channel'])('supports administrator external destination %s', async url => {
    await sendGlobalPhoneNotification({ data: { ro: 'Canalul nostru', ru: '', linkLabel: 'TikTok', linkUrl: url } });
    expect(mocks.send).toHaveBeenCalledWith('send_global_announcement_with_link', expect.objectContaining({ _link_label: 'TikTok', _link_url: url }));
    expect(announcementLink('TikTok', url)).toEqual({ label: 'TikTok', url });
  });
  it.each(['javascript:alert(1)', 'http://example.com', 'https://user:secret@example.com', 'https://localhost', 'https://127.0.0.1', 'not-a-link'])('rejects unsafe link %s', url => {
    expect(announcementInput.safeParse({ ro: 'Canal', ru: '', linkLabel: 'TikTok', linkUrl: url }).success).toBe(false);
    expect(announcementLink('TikTok', url)).toBeNull();
  });
  it('requires both the destination and its visible label', () => {
    expect(announcementInput.safeParse({ ro: 'Canal', ru: '', linkLabel: 'TikTok' }).success).toBe(false);
    expect(announcementInput.safeParse({ ro: 'Canal', ru: '', linkUrl: 'https://t.me/exgaming' }).success).toBe(false);
  });
  it('accepts the TikTok address from the screenshot and sends a complete HTTPS link', async () => {
    const input = { ro: 'Anunț', ru: '', linkLabel: '@zara_ff180', linkUrl: 'www.tiktok.com/@zara_ff180' };
    expect(announcementInput.parse(input).linkUrl).toBe('https://www.tiktok.com/@zara_ff180');
    expect(announcementLink(input.linkLabel, input.linkUrl)).toEqual({ label: '@zara_ff180', url: 'https://www.tiktok.com/@zara_ff180' });
    await sendGlobalPhoneNotification({ data: input });
    expect(mocks.send).toHaveBeenCalledWith('send_global_announcement_with_link', expect.objectContaining({ _link_label: '@zara_ff180', _link_url: 'https://www.tiktok.com/@zara_ff180' }));
  });
  it.each(['youtube.com/@exgaming', 'instagram.com/exgaming', 't.me/exgaming'])('completes scheme-less social address %s', linkUrl => {
    expect(announcementInput.parse({ ro: 'Anunț', ru: '', linkLabel: 'Canal', linkUrl }).linkUrl).toBe(`https://${linkUrl}`);
  });
});