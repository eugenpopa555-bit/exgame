import { allowAction } from './rate-limit.server';

/**
 * The owner's Admin switch for the daily EX AI caps. A setting that cannot be read keeps the caps
 * on: an outage must never open unlimited paid usage. The credit pause is a separate check.
 */
export async function aiDailyLimitsOn(): Promise<boolean> {
  try {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data, error } = await db.from('site_settings').select('ai_daily_limits').eq('id', 1).maybeSingle();
    if (error || !data) return true;
    return data.ai_daily_limits !== false;
  } catch { return true; }
}

/** A daily usage cap of EX AI: counted only while the owner keeps the caps on. Anti-spam and duplicate guards keep using `allowAction`. */
export async function allowUsage(key: string, limit: number, seconds: number): Promise<boolean> {
  if (!(await aiDailyLimitsOn())) return true;
  return allowAction(key, limit, seconds);
}
