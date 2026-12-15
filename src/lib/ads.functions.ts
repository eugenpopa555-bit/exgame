import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { AD_PLACE_IDS, validAdSlot, validAdUnit, validPublisher, type AdSettings } from './ads';

export type AdsAdminState = AdSettings & { today: { rewards: number; coins: number } };
const chisinauToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(new Date());

async function readState(): Promise<AdsAdminState> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const [settings, rewards] = await Promise.all([
    db.from('ad_settings').select('*').eq('id', 1).single(),
    db.from('ad_entry_rewards').select('coins').eq('day', chisinauToday()).limit(20000),
  ]);
  if (settings.error || rewards.error) throw new Error('Ad settings could not be read');
  const s = settings.data;
  return {
    enabled: s.enabled, interstitialUnit: s.interstitial_unit, rewardedUnit: s.rewarded_unit, places: s.places, everyGames: s.every_games,
    minGapSeconds: s.min_gap_seconds, dailyCap: s.daily_cap, entryEnabled: s.entry_enabled, entryCoins: s.entry_coins, entryInterstitial: s.entry_interstitial,
    webEnabled: s.web_enabled, webPublisherId: s.web_publisher_id, webSlotAfterGame: s.web_slot_after_game,
    today: { rewards: (rewards.data ?? []).length, coins: (rewards.data ?? []).reduce((sum, row) => sum + row.coins, 0) },
  };
}

/** Only a verified superadmin reads the ad switches with today's totals. */
export const adminAds = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdsAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    return readState();
  });

const unit = z.string().trim().refine((value) => value === '' || validAdUnit(value));
/** Only a verified superadmin switches ads on or off and chooses where and how often they appear. */
export const adminSaveAds = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((value: unknown) => z.object({
    enabled: z.boolean(), interstitialUnit: unit, rewardedUnit: unit, places: z.array(z.string()).max(40).refine((list) => list.every((id) => AD_PLACE_IDS.includes(id))),
    everyGames: z.number().int().min(1).max(20), minGapSeconds: z.number().int().min(30).max(3600), dailyCap: z.number().int().min(0).max(100),
    entryEnabled: z.boolean(), entryCoins: z.number().int().min(0).max(1000), entryInterstitial: z.boolean(),
    webEnabled: z.boolean(),
    webPublisherId: z.string().trim().refine((value) => value === '' || validPublisher(value)),
    webSlotAfterGame: z.string().trim().refine((value) => value === '' || validAdSlot(value)),
  }).parse(value))
  .handler(async ({ data, context }): Promise<AdsAdminState> => {
    const { data: isAdmin } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'superadmin' });
    if (!isAdmin) throw new Error('forbidden');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { error } = await db.from('ad_settings').update({
      enabled: data.enabled, interstitial_unit: data.interstitialUnit, rewarded_unit: data.rewardedUnit, places: [...new Set(data.places)], every_games: data.everyGames,
      min_gap_seconds: data.minGapSeconds, daily_cap: data.dailyCap, entry_enabled: data.entryEnabled, entry_coins: data.entryCoins, entry_interstitial: data.entryInterstitial,
      web_enabled: data.webEnabled, web_publisher_id: data.webPublisherId, web_slot_after_game: data.webSlotAfterGame,
      updated_at: new Date().toISOString(),
    }).eq('id', 1);
    if (error) throw new Error('Ad settings could not be saved');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'ad_settings', target: null, details: data });
    return readState();
  });

/** Pays the entry-ads coins to the caller, at most once per day; the database decides the amount. */
export const claimAdEntry = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ paid: boolean; coins: number }> => {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data, error } = await db.rpc('ad_entry_claim', { _user: context.userId });
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Ad reward could not be paid');
    return { paid: data['paid'] === true, coins: typeof data['coins'] === 'number' ? data['coins'] : 0 };
  });
