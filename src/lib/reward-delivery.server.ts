import { supabaseAdmin as db } from '@/integrations/supabase/client.server';
import { createNexusRewardOrder } from './nexus.server';
import { lookupAccount } from './ff.server';
import { rewardProduct } from './game-rewards';

export async function processGameRewards(token: string) {
  let delivered = 0;
  const slot = async () => {
    const { data, error } = await db.rpc('nexus_take_request_slot');
    return !error && data === true;
  };
  const { data: checks, error: checkError } = await db.rpc('claim_game_reward_checks');
  if (checkError) throw new Error('Queue unavailable');
  for (const item of checks ?? []) {
    if (!item.supplier_order_id || !await slot()) continue;
    try {
      const response = await fetch(`https://nexus.amadeustech.dev/api/v3/orders/${encodeURIComponent(item.supplier_order_id)}`, { headers: { Authorization: `Shop ${token}` }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) continue;
      const order = await response.json() as Record<string, unknown>;
      if (String(order['id']) !== item.supplier_order_id || order['externalId'] !== `exgame-reward:${item.id}` || order['product'] !== item.product_id || order['amount'] !== 1) continue;
      const status = order['status'] === 'completed' ? 'delivered' : order['status'] === 'failed' ? 'failed' : 'submitted';
      const { error } = await db.from('game_reward_orders').update({ status }).eq('id', item.id).eq('lease_id', item.lease_id ?? '').eq('status', 'submitted');
      if (!error && status === 'delivered') delivered++;
    } catch { /* Keep pending orders available for read-only reconciliation. */ }
  }
  const { data: controls } = await db.from('game_reward_controls').select('wheel_enabled').eq('id', true).maybeSingle();
  if (!controls?.wheel_enabled) return { delivered };
  const { data: pending } = await db.from('game_reward_orders').select('*').in('status', ['pending','held']).order('created_at').limit(4);
  for (const item of pending ?? []) {
    if (item.game !== 'lucky-wheel') continue;
    const { data: owner, error: ownerError } = await db.from('profiles').select('ff_uid,ff_region,banned').eq('id', item.user_id).maybeSingle();
    if (ownerError) continue;
    if (!owner || owner.banned || owner.ff_uid !== item.ff_uid) {
      await db.from('game_reward_orders').update({ status: 'review' }).eq('id', item.id).in('status', ['pending','held']);
      continue;
    }
    const account = await lookupAccount(item.ff_region, item.ff_uid).catch(() => null);
    if (account?.status !== 'verified' || !account.data?.serverRegion) continue;
    const product = rewardProduct(account.data.serverRegion, item.diamonds);
    if (!product || !await slot()) continue;
    const response = await fetch(`https://nexus.amadeustech.dev/api/v3/products/${encodeURIComponent(product)}`, { headers: { Authorization: `Shop ${token}` }, signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!response?.ok) continue;
    const p = await response.json() as Record<string, unknown>;
    if (p['id'] !== product || p['type'] !== 'topup' || typeof p['price'] !== 'number' || p['price'] <= 0) continue;
    // Reserve an API slot before the budget so rate exhaustion cannot strand a reservation.
    if (!await slot()) continue;
    const { data: lease, error } = await db.rpc('reserve_game_reward', { _id: item.id, _product: product, _price: p['price'] });
    if (error || !lease) continue;
    try {
      const order = await createNexusRewardOrder({ token, rewardId: item.id, product, uid: item.ff_uid, maxPrice: p['price'] });
      const status = order.status === 'completed' ? 'delivered' : order.status === 'failed' ? 'failed' : 'submitted';
      const { error: saveError } = await db.from('game_reward_orders').update({ status, supplier_order_id: String(order.id), updated_at: new Date().toISOString() }).eq('id', item.id).eq('lease_id', lease).eq('status', 'sending');
      if (!saveError && status === 'delivered') delivered++;
    } catch {
      await db.from('game_reward_orders').update({ status: 'review' }).eq('id', item.id).eq('lease_id', lease).eq('status', 'sending');
    }
  }
  return { delivered };
}