import { beforeEach, describe, expect, it, vi } from 'vitest';
import { announcementBody, announcementInput } from '@/lib/announcements';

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
    expect(mocks.send).toHaveBeenCalledWith('send_global_announcement_with_image', expect.objectContaining({ _admin: '11111111-1111-4111-8111-111111111111', _ro: 'Anunț', _ru: '' }));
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
    expect(mocks.send).toHaveBeenCalledWith('send_global_announcement_with_image', expect.objectContaining({ _image: imagePath, _ro: 'Anunț cu poză' }));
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
});