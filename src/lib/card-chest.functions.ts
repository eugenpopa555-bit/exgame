import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { validChestChances } from './card-chest';

export type CardChestAdminState = {
  enabled: boolean; rare: number; epic: number; legend: number; priceTwo: number; priceThree: number;
  albumEnabled: boolean; albumDiamonds: number; albumStock: number;
  today: { openings: number; paid: number }; albumsPaid: number;
};

const chisinauToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(new Date());

async function readState(): Promise<CardChestAdminState> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const day = chisinauToday();
  const [settings, opens, paid, albums] = await Promise.all([
    db.from('card_chest_settings').select('enabled, pct_rare, pct_epic, pct_legend, price_two, price_three, album_enabled, album_diamonds, album_stock').eq('id', 1).single(),
    db.from('card_chest_opens').select('id', { count: 'exact', head: true }).eq('day', day),
    db.from('card_chest_opens').select('id', { count: 'exact', head: true }).eq('day', day).eq('kind', 'paid'),
    db.from('card_set_rewards').select('user_id', { count: 'exact', head: true }).eq('set_name', 'all'),
  ]);
  if (settings.error || opens.error || paid.error || albums.error) throw new Error('Chest settings could not be read');
  const s = settings.data;
  return {
    enabled: s.enabled, rare: Number(s.pct_rare), epic: Number(s.pct_epic), legend: Number(s.pct_legend), priceTwo: s.price_two, priceThree: s.price_three,
    albumEnabled: s.album_enabled, albumDiamonds: s.album_diamonds, albumStock: s.album_stock,
    today: { openings: opens.count ?? 0, paid: paid.count ?? 0 }, albumsPaid: albums.count ?? 0,
  };
}

/** Only a verified superadmin reads the chest chances and the album prize. */
export const adminCardChest = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CardChestAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    return readState();
  });

/** Only a verified superadmin changes the chances or switches the album's diamond prize on; the prize pays only while it is on with prizes left. */
export const adminSaveCardChest = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({
    enabled: z.boolean(), rare: z.number().min(0).max(100), epic: z.number().min(0).max(100), legend: z.number().min(0).max(100),
    albumEnabled: z.boolean(), albumDiamonds: z.number().int().min(1).max(5000), albumStock: z.number().int().min(0).max(100000),
  }).refine(validChestChances).parse(value))
  .handler(async ({ data, context }): Promise<CardChestAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('card_chest_settings').update({
      enabled: data.enabled, pct_rare: data.rare, pct_epic: data.epic, pct_legend: data.legend,
      album_enabled: data.albumEnabled, album_diamonds: data.albumDiamonds, album_stock: data.albumStock, updated_at: new Date().toISOString(),
    }).eq('id', 1);
    if (error) throw new Error('Chest settings could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'card_chest_settings', target: null, details: data });
    return readState();
  });
