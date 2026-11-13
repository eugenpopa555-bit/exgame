import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const getGameRewardControls = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('game_reward_controls').select('wheel_enabled,diamond_enabled,daily_limit_usd,diamond_prize').eq('id', true).maybeSingle();
  if (error) throw new Error('EX GAMING: setările nu sunt disponibile');
  return data ?? { wheel_enabled: false, diamond_enabled: false, daily_limit_usd: 10, diamond_prize: 110 };
});
export const getMyGameRewards = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('game_reward_orders').select('id,game,diamonds,status,created_at').eq('user_id', context.userId).order('created_at', { ascending: false }).limit(10);
  if (error) throw new Error('EX GAMING: premiile nu sunt disponibile');
  return data ?? [];
});