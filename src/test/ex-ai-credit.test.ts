import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aiCreditsPaused } from '@/lib/ex-ai-credit.server';
import { authenticateLiveRequest } from '@/lib/live-relay.server';

const mocks = vi.hoisted(() => ({ from: vi.fn(), readSetting: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from } }));

describe('EX AI administrator credit pause', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockImplementation((table: string) => {
      if (table === 'site_settings') return { select: () => ({ eq: () => ({ maybeSingle: mocks.readSetting }) }) };
      throw new Error(`Unexpected table: ${table}`);
    });
  });

  it('stays paused when the setting is enabled', async () => {
    mocks.readSetting.mockResolvedValue({ data: { ai_credit_pause: true }, error: null });
    expect(await aiCreditsPaused()).toBe(true);
  });

  it('allows AI only after the administrator disables the pause', async () => {
    mocks.readSetting.mockResolvedValue({ data: { ai_credit_pause: false }, error: null });
    expect(await aiCreditsPaused()).toBe(false);
  });

  it('fails closed when the setting is missing or cannot be read', async () => {
    mocks.readSetting.mockResolvedValueOnce({ data: null, error: null });
    expect(await aiCreditsPaused()).toBe(true);
    mocks.readSetting.mockResolvedValueOnce({ data: null, error: new Error('unavailable') });
    expect(await aiCreditsPaused()).toBe(true);
  });

  it('does not touch voice tickets while the credit pause is active', async () => {
    mocks.readSetting.mockResolvedValue({ data: { ai_credit_pause: true }, error: null });
    const request = new Request('https://exgame.app/api/live?ticket=00000000-0000-4000-8000-000000000001');
    expect(await authenticateLiveRequest(request)).toBeNull();
    expect(mocks.from).toHaveBeenCalledWith('site_settings');
    expect(mocks.from).not.toHaveBeenCalledWith('ai_voice_tickets');
  });
});
