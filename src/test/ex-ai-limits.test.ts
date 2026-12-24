import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allowUsage } from '@/lib/ex-ai-limits.server';

const mocks = vi.hoisted(() => ({ readSetting: vi.fn(), rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.readSetting }) }) }), rpc: mocks.rpc } }));

describe('EX AI daily limits switch', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.rpc.mockResolvedValue({ data: false, error: null }); });

  it('lets a picture through without counting while the owner keeps the limits off', async () => {
    mocks.readSetting.mockResolvedValue({ data: { ai_daily_limits: false }, error: null });
    expect(await allowUsage('exai-account-img:a', 2, 86400)).toBe(true);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('refuses past the daily cap once the owner turns the limits on', async () => {
    mocks.readSetting.mockResolvedValue({ data: { ai_daily_limits: true }, error: null });
    expect(await allowUsage('exai-account-img:a', 2, 86400)).toBe(false);
    expect(mocks.rpc).toHaveBeenCalledWith('rate_limit_take', { _key: 'exai-account-img:a', _limit: 2, _seconds: 86400 });
  });

  it('keeps the limits on when the setting cannot be read', async () => {
    mocks.readSetting.mockResolvedValue({ data: null, error: new Error('unavailable') });
    expect(await allowUsage('exai-account-img:a', 2, 86400)).toBe(false);
  });
});
