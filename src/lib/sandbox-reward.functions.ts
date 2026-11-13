import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const readSandboxReward = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('sandbox_reward_attempts').select('code,diamonds,status,created_at').eq('user_id', context.userId).maybeSingle();
  if (error) throw new Error('EX GAMING: test indisponibil');
  return data;
});

export const trySandboxReward = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('begin_sandbox_reward_attempt');
  const attempt = data?.[0];
  if (error || !attempt) throw new Error('EX GAMING: test indisponibil');
  const { processSandboxAttempt } = await import('./sandbox-reward.server');
  await processSandboxAttempt(attempt.id);
  const { data: result, error: readError } = await context.supabase.from('sandbox_reward_attempts').select('code,diamonds,status,created_at').eq('user_id', context.userId).single();
  if (readError) throw new Error('EX GAMING: test indisponibil');
  return result;
});