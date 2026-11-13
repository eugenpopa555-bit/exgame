import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { parseWheelState } from './lucky-wheel';

export const getWheelStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('reward_wheel_status');
  if (error) throw new Error('Wheel unavailable');
  return parseWheelState(data);
});
export const spinWheel = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('spin_reward_wheel');
  if (error) throw new Error('Wheel unavailable');
  return parseWheelState(data);
});