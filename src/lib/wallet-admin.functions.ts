import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { walletAuditSchema } from './wallet-admin';

/** One player's prizes, wallet and inconsistencies by Free Fire ID; the database re-checks the administrator. */
export const auditWallet = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth]).validator((d: unknown) => z.object({ uid: z.string().trim().regex(/^\d{5,20}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!allowed) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: out, error } = await supabaseAdmin.rpc('admin_wallet_audit', { _admin: context.userId, _uid: data.uid });
    if (error) throw new Error('Wallet check failed');
    return out === null ? null : walletAuditSchema.parse(out);
  });

/** Moves a player's eligible prizes still outside the wallet into it; each prize is credited once. */
export const repairWallet = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth]).validator((d: unknown) => z.object({ target: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!allowed) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: out, error } = await supabaseAdmin.rpc('admin_wallet_repair', { _admin: context.userId, _target: data.target });
    if (error) throw new Error('Wallet repair failed');
    return { credited: Number(out ?? 0) };
  });
