import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), update: vi.fn(), eq: vi.fn(), submit: vi.fn(), from: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.rpc, from: mocks.from } }));
vi.mock('@/lib/nexus.server', () => ({ createNexusSandboxProbe: mocks.submit }));
import { processSandboxAttempt } from '@/lib/sandbox-reward.server';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXUS_TEST_API_TOKEN', 'test-only');
  mocks.eq.mockReturnValue({ eq: mocks.eq, then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve) });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.from.mockReturnValue({ update: mocks.update });
});

describe('one isolated sandbox attempt', () => {
  it('submits only one order when simultaneous requests share the same attempt', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: false });
    mocks.submit.mockResolvedValue({ id: 42, status: 'completed' });
    await Promise.all([processSandboxAttempt('attempt-1'), processSandboxAttempt('attempt-1')]);
    expect(mocks.submit).toHaveBeenCalledTimes(1);
    expect(mocks.submit).toHaveBeenCalledWith({ token: 'test-only', probeId: 'attempt-1', outcome: 'success' });
    expect(mocks.update).toHaveBeenCalledWith({ status: 'confirmed', supplier_order_id: '42' });
    expect(mocks.from).toHaveBeenCalledWith('sandbox_reward_attempts');
    expect(mocks.from).not.toHaveBeenCalledWith('game_reward_orders');
  });
  it('does not resubmit a previously consumed attempt', async () => {
    mocks.rpc.mockResolvedValue({ data: false });
    await processSandboxAttempt('attempt-1');
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it('keeps an ambiguous delivery in review without a retry or success claim', async () => {
    mocks.rpc.mockResolvedValue({ data: true });
    mocks.submit.mockRejectedValue(new Error('timeout'));
    await processSandboxAttempt('attempt-1');
    expect(mocks.submit).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith({ status: 'review' });
    expect(mocks.update).not.toHaveBeenCalledWith(expect.objectContaining({ status: 'confirmed' }));
  });
});