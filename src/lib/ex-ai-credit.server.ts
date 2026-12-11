/** Fail closed: an unavailable setting must never authorize paid AI usage. */
export async function aiCreditsPaused(): Promise<boolean> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data, error } = await db.from('site_settings').select('ai_credit_pause').eq('id', 1).maybeSingle();
  if (error || !data) return true;
  return data.ai_credit_pause;
}
