import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { validOutfitChances } from './outfit-spin';

export type OutfitSpinAdminState = {
  enabled: boolean; clothes: number; d110: number; d572: number; costs: [number, number];
  today: { spins: number; paid: number; clothes: number; diamonds: number; income: number; coins: number };
};

const chisinauToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(new Date());

async function readState(): Promise<OutfitSpinAdminState> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const [settings, spins] = await Promise.all([
    db.from('outfit_spin_settings').select('enabled, pct_clothes, pct_d110, pct_d572, cost_second, cost_third').eq('id', 1).single(),
    db.from('outfit_spins').select('kind, outcome, diamonds, coins, cost').eq('day', chisinauToday()).limit(20000),
  ]);
  if (settings.error || spins.error) throw new Error('Wheel settings could not be read');
  const s = settings.data, rows = spins.data ?? [];
  return {
    enabled: s.enabled, clothes: Number(s.pct_clothes), d110: Number(s.pct_d110), d572: Number(s.pct_d572), costs: [s.cost_second, s.cost_third],
    today: {
      spins: rows.length, paid: rows.filter((row) => row.kind === 'paid').length,
      clothes: rows.filter((row) => row.diamonds === 0 && row.coins === 0).length,
      diamonds: rows.reduce((sum, row) => sum + row.diamonds, 0), income: rows.reduce((sum, row) => sum + row.cost, 0), coins: rows.reduce((sum, row) => sum + row.coins, 0),
    },
  };
}

/** Only a verified superadmin reads the wardrobe wheel chances and today's totals. */
export const adminOutfitSpin = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OutfitSpinAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    return readState();
  });

/** Only a verified superadmin changes the chances; together they can never exceed 100%. There is no chance for 999. */
export const adminSaveOutfitSpin = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ enabled: z.boolean(), clothes: z.number().min(0).max(100), d110: z.number().min(0).max(100), d572: z.number().min(0).max(100) }).refine(validOutfitChances).parse(value))
  .handler(async ({ data, context }): Promise<OutfitSpinAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('outfit_spin_settings').update({ enabled: data.enabled, pct_clothes: data.clothes, pct_d110: data.d110, pct_d572: data.d572, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) throw new Error('Wheel settings could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'outfit_spin_settings', target: null, details: data });
    return readState();
  });
