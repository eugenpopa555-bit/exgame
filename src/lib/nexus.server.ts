type NexusOrder = { id: number | string; status: 'pending' | 'completed' | 'failed'; product: string; externalId: string; totalPrice: number };
type OrderInput = { token: string; rewardId: string; product: string; maxPrice: number };
const NEXUS_PRODUCTION = 'https://nexus.amadeustech.dev';
const NEXUS_SANDBOX = 'https://nexus-sandbox.amadeustech.dev';

export function createNexusRewardOrder(input: OrderInput & { uid: string }): Promise<NexusOrder> {
  return submitOrder(input, NEXUS_PRODUCTION, { player_id: input.uid });
}

// Fixed host, fictitious product/account and separate token: a probe cannot fund a real player.
export function createNexusSandboxProbe(input: { token: string; probeId: string; outcome: 'success' | 'fail' | 'pending_success' }): Promise<NexusOrder> {
  if (!['success', 'fail', 'pending_success'].includes(input.outcome)) throw new Error('Invalid test outcome');
  return submitOrder({ token: input.token, rewardId: `sandbox:${input.probeId}`, product: 'test-1:det-topup:p1', maxPrice: 0.515 }, NEXUS_SANDBOX, { account: 'exgame-synthetic-test', outcome: input.outcome });
}

async function submitOrder(input: OrderInput, baseUrl: string, deliveryData: Record<string, string>): Promise<NexusOrder> {
  const response = await fetch(`${baseUrl}/api/v3/orders`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Shop ${input.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: input.product, amount: 1, deliveryData, externalId: `exgame-reward:${input.rewardId}`, maxTotalPrice: input.maxPrice, allowSplit: false }),
  });
  // A timeout/unknown failure must never be blindly retried: failed orders release externalId.
  if (!response.ok) throw new Error(`EX GAMING: supplier request needs review (${response.status})`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object') throw new Error('EX GAMING: delivery needs review');
  const r = data as Record<string, unknown>;
  if ((typeof r['id'] !== 'number' && typeof r['id'] !== 'string') || !['pending','completed','failed'].includes(String(r['status'])) || r['amount'] !== 1 || r['product'] !== input.product || r['externalId'] !== `exgame-reward:${input.rewardId}` || typeof r['totalPrice'] !== 'number' || !Number.isFinite(r['totalPrice']) || r['totalPrice'] < 0 || r['totalPrice'] > input.maxPrice) throw new Error('EX GAMING: delivery needs review');
  return { id: r['id'], status: r['status'] as NexusOrder['status'], product: input.product, externalId: `exgame-reward:${input.rewardId}`, totalPrice: r['totalPrice'] };
}