import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { announcementInput } from './announcements';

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
  .inputValidator((d: unknown) => announcementInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!allowed) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: counts, error } = await supabaseAdmin.rpc('send_global_announcement_with_link', { _ro: data.ro, _ru: data.ru, _event: crypto.randomUUID(), _admin: context.userId, ...(data.imagePath ? { _image: data.imagePath } : {}), ...(data.linkUrl && data.linkLabel ? { _link_label: data.linkLabel, _link_url: data.linkUrl } : {}) });
    if (error) throw new Error('Notification could not be queued');
    return { recipients: counts?.[0]?.recipients ?? 0, queued: counts?.[0]?.queued ?? 0 };
  });