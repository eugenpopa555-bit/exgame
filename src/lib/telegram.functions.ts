import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const telegramStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data, error } = await db.from('telegram_links').select('linked_at').eq('user_id', context.userId).maybeSingle();
    if (error) throw new Error('Telegram unavailable');
    return { connected: !!data };
  });

export const connectTelegram = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: profile, error: profileError } = await context.supabase.from('profiles').select('banned').eq('id', context.userId).single();
    if (profileError || !profile || profile.banned) throw new Error('Forbidden');
    const { randomBytes, createHash } = await import('node:crypto');
    const token = randomBytes(32).toString('hex');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('telegram_link_tokens').upsert({ user_id: context.userId, token_hash: createHash('sha256').update(token).digest('hex'), expires_at: new Date(Date.now() + 10 * 60000).toISOString() });
    if (error) throw new Error('Telegram connection unavailable');
    return { url: `https://t.me/EX_FFBOT?start=${token}` };
  });

export const disconnectTelegram = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('telegram_links').delete().eq('user_id', context.userId);
    if (error) throw new Error('Telegram removal unavailable');
    const { error: tokenError } = await db.from('telegram_link_tokens').delete().eq('user_id', context.userId);
    if (tokenError) throw new Error('Telegram removal unavailable');
    return { ok: true };
  });