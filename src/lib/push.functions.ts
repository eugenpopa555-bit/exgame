import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const tokenInput = z.object({ token: z.string().min(20).max(4096) });
export const registerPhone = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth]).inputValidator((d: unknown) => tokenInput.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc('register_push_device', { _token: data.token });
    if (error) throw new Error('Phone registration failed');
    return { ok: true };
  });
export const unregisterPhone = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth]).inputValidator((d: unknown) => tokenInput.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc('unregister_push_device', { _token: data.token });
    if (error) throw new Error('Phone removal failed');
    return { ok: true };
  });
export const sendGlobalPhoneNotification = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ro: z.string().trim().max(500), ru: z.string().trim().max(500) }).refine(v => Boolean(v.ro || v.ru)).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!allowed) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: count, error } = await supabaseAdmin.rpc('queue_global_phone_push', { _ro: data.ro, _ru: data.ru, _event: crypto.randomUUID() });
    if (error) throw new Error('Notification could not be queued');
    return { queued: count ?? 0 };
  });