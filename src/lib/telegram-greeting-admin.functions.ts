import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const greetingAdminStatus = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
  if (role.error || !role.data) throw new Error('Forbidden');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const state = await db.from('telegram_greeting_control').select('paused,pause_reason').eq('id', true).single();
  if (state.error) throw new Error('Greeting status unavailable');
  return state.data;
});

export const greetingAdminResume = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
  if (role.error || !role.data) throw new Error('Forbidden');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const unfinished = await db.from('telegram_greeting_images').select('kind').eq('status', 'generating').limit(1);
  if (unfinished.error) throw new Error('Greeting status unavailable');
  if (unfinished.data?.length) throw new Error('Verifică generarea neterminată înainte de reluare.');
  const result = await db.from('telegram_greeting_control').update({ paused: false, pause_reason: null }).eq('id', true);
  if (result.error) throw new Error('Greeting resume unavailable');
  return { ok: true };
});