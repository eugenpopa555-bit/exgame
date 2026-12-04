import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { WHEEL_GIFT_PRIZES } from './wheel-admin';

const resetInput = z.object({ target: z.string().uuid().nullable(), notify: z.boolean() });
const giftInput = z.object({ target: z.string().uuid(), diamonds: z.union([z.literal(0), ...WHEEL_GIFT_PRIZES.map(p => z.literal(p))] as [z.ZodLiteral<number>, z.ZodLiteral<number>, ...z.ZodLiteral<number>[]]) });

/** Clears the daily wait for everyone or one player; the database re-checks the administrator. */
export const resetWheelSpins = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth]).validator((d: unknown) => resetInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!allowed) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: out, error } = await supabaseAdmin.rpc('admin_wheel_reset', { _admin: context.userId, _target: data.target as string, _notify: data.notify, _event: crypto.randomUUID() });
    if (error) throw new Error('Wheel reset failed');
    return { reset: Number((out as { reset?: number } | null)?.reset ?? 0) };
  });

/** Chooses (or with 0 cancels) the prize a player wins on the next spin. */
export const setWheelGift = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth]).validator((d: unknown) => giftInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!allowed) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.rpc('admin_wheel_gift', { _admin: context.userId, _target: data.target, _diamonds: data.diamonds });
    if (error) throw new Error('Wheel prize could not be saved');
    return { ok: true };
  });
