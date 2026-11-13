import { supabaseAdmin as db } from '@/integrations/supabase/client.server';
import { createNexusSandboxProbe } from './nexus.server';

export async function processSandboxAttempt(id: string) {
  const token = process.env['NEXUS_TEST_API_TOKEN'];
  if (!token) throw new Error('EX GAMING: test indisponibil');
  const { data: claimed, error } = await db.rpc('claim_sandbox_reward_attempt', { _id: id });
  if (error) throw new Error('EX GAMING: test indisponibil');
  if (!claimed) return;
  try {
    const order = await createNexusSandboxProbe({ token, probeId: id, outcome: 'success' });
    const { error: saveError } = await db.from('sandbox_reward_attempts').update({ status: order.status === 'completed' ? 'confirmed' : order.status === 'failed' ? 'failed' : 'submitted', supplier_order_id: String(order.id) }).eq('id', id).eq('status', 'sending');
    if (saveError) throw new Error('Save failed');
  } catch {
    // Never resubmit an ambiguous write, even if the player taps again.
    await db.from('sandbox_reward_attempts').update({ status: 'review' }).eq('id', id).eq('status', 'sending');
  }
}