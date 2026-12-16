import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { validChances } from './entry-spin';

export type EntrySpinAdminState = {
  enabled: boolean; one: number; five: number; ten: number; box: number; cost: number;
  today: { spins: number; paid: number; diamonds: number; income: number; boxes: number };
};

const chisinauToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(new Date());

async function readState(): Promise<EntrySpinAdminState> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const [settings, spins] = await Promise.all([
    db.from('entry_spin_settings').select('enabled, pct_one, pct_five, pct_ten, pct_box, paid_cost').eq('id', 1).single(),
    db.from('entry_spins').select('kind, outcome, diamonds, cost').eq('day', chisinauToday()).limit(20000),
  ]);
  if (settings.error || spins.error) throw new Error('Spin settings could not be read');
  const rows = (spins.data ?? []).filter((row) => row.outcome !== 'skip');
  return {
    enabled: settings.data.enabled, one: Number(settings.data.pct_one), five: Number(settings.data.pct_five), ten: Number(settings.data.pct_ten), box: Number(settings.data.pct_box), cost: settings.data.paid_cost,
    today: {
      spins: rows.length, paid: rows.filter((row) => row.kind === 'paid').length,
      diamonds: rows.reduce((sum, row) => sum + row.diamonds, 0), income: rows.reduce((sum, row) => sum + row.cost, 0),
      boxes: rows.filter((row) => row.outcome === 'box').length,
    },
  };
}

/** Only a verified superadmin reads the entry-spin chances and today's totals. */
export const adminEntrySpin = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EntrySpinAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    return readState();
  });

/** Only a verified superadmin changes the chances; they can never add up to more than 100%. */
export const adminSaveEntrySpin = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({ enabled: z.boolean(), one: z.number().min(0).max(100), five: z.number().min(0).max(100), ten: z.number().min(0).max(100), box: z.number().min(0).max(100) }).refine(validChances).parse(value))
  .handler(async ({ data, context }): Promise<EntrySpinAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('entry_spin_settings').update({ enabled: data.enabled, pct_one: data.one, pct_five: data.five, pct_ten: data.ten, pct_box: data.box, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) throw new Error('Spin settings could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'entry_spin_settings', target: null, details: data });
    return readState();
  });

export type EntryReplayResult = { spins: number; cubes: number; trainings: number; outfits: number; chests: number; sentToday: number };

/** Only a verified superadmin sends today's entry screens (reel, cube, training, flame wardrobe wheel, key chest) to every player again; the database rechecks the role. */
export const adminReplayEntry = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EntryReplayResult> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data, error } = await db.rpc('admin_entry_replay', { _admin: context.userId });
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Entry screens could not be sent again');
    const count = (key: string) => { const value = data[key]; return typeof value === 'number' ? value : 0; };
    const result = { spins: count('spins'), cubes: count('cubes'), trainings: count('trainings'), outfits: count('outfits'), chests: count('chests'), sentToday: count('sentToday') };
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'entry_replay', target: null, details: result });
    return result;
  });
