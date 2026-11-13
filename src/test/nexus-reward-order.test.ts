import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNexusRewardOrder } from '@/lib/nexus.server';
afterEach(() => vi.unstubAllGlobals());
const input = { token: 'test-only', rewardId: 'reward-1', product: 'free-fire:diamonds-cis:110', uid: '12345678', maxPrice: 0.824 };
const valid = { id: 42, status: 'completed', product: input.product, externalId: 'exgame-reward:reward-1', amount: 1, totalPrice: 0.824 };
describe('Nexus reward spending safety', () => {
  it('sends a stable external ID and caps the exact price for one package', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(valid)); vi.stubGlobal('fetch', fetcher);
    expect((await createNexusRewardOrder(input)).status).toBe('completed');
    const call = fetcher.mock.calls[0];
    if (!call) throw new Error('Expected an order request');
    const body = JSON.parse(call[1].body);
    expect(body).toEqual({ product: input.product, amount: 1, deliveryData: { player_id: '12345678' }, externalId: 'exgame-reward:reward-1', maxTotalPrice: 0.824, allowSplit: false });
  });
  it('does not retry an ambiguous supplier failure', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('timeout')); vi.stubGlobal('fetch', fetcher);
    await expect(createNexusRewardOrder(input)).rejects.toThrow(); expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects completion for a different reward or larger quantity', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...valid, externalId: 'other', amount: 2 })));
    await expect(createNexusRewardOrder(input)).rejects.toThrow();
  });
  it('rejects a total above the reserved supplier cost', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...valid, totalPrice: 1 })));
    await expect(createNexusRewardOrder(input)).rejects.toThrow();
  });
});