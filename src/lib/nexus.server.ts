type NexusOrder = { id: number | string; status: 'pending' | 'completed' | 'failed'; product: string; externalId: string; totalPrice: number };
export async function createNexusRewardOrder(input: { token: string; rewardId: string; product: string; uid: string; maxPrice: number }): Promise<NexusOrder> {
  const response = await fetch('https://nexus.amadeustech.dev/api/v3/orders', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Shop ${input.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: input.product, amount: 1, deliveryData: { player_id: input.uid }, externalId: `exgame-reward:${input.rewardId}`, maxTotalPrice: input.maxPrice, allowSplit: false }),
  });
  // A timeout/unknown failure must never be blindly retried: failed orders release externalId.
  if (!response.ok) throw new Error(`EX GAMING: supplier request needs review (${response.status})`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object') throw new Error('EX GAMING: delivery needs review');
  const r = data as Record<string, unknown>;
  if ((typeof r['id'] !== 'number' && typeof r['id'] !== 'string') || !['pending','completed','failed'].includes(String(r['status'])) || r['amount'] !== 1 || r['product'] !== input.product || r['externalId'] !== `exgame-reward:${input.rewardId}` || typeof r['totalPrice'] !== 'number' || !Number.isFinite(r['totalPrice']) || r['totalPrice'] < 0 || r['totalPrice'] > input.maxPrice) throw new Error('EX GAMING: delivery needs review');
  return { id: r['id'], status: r['status'] as NexusOrder['status'], product: input.product, externalId: `exgame-reward:${input.rewardId}`, totalPrice: r['totalPrice'] };
}