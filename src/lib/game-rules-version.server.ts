/** Only a just-issued, caller-owned unfinished attempt may receive new gameplay rules. */
export async function markExtremeAttempt(table: 'runner_sessions' | 'jump_sessions' | 'dash_sessions' | 'swing_sessions' | 'puzzle_sessions' | 'racing_sessions', id: string, userId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const saved = await supabaseAdmin.from(table).update({ rules_version: 2 })
    .eq('id', id).eq('user_id', userId).is('finished_at', null).select('id').single();
  if (saved.error || !saved.data) throw new Error('Game unavailable');
  return 2;
}
