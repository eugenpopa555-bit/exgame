import { supabase } from '@/integrations/supabase/client';

export async function readKwRoom(id: string) {
  const { data: war, error } = await supabase.from('clan_wars').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!war) return null;
  const ids = [war.from_clan_id, war.to_clan_id].filter((value): value is string => typeof value === 'string');
  const { data: clans, error: clanError } = await supabase.from('clans').select('id,name,logo_url,guild_id').in('id', ids);
  if (clanError) throw clanError;
  const byId = new Map((clans ?? []).map(clan => [clan.id, clan]));
  return { ...war, from: byId.get(war.from_clan_id) ?? null, to: war.to_clan_id ? byId.get(war.to_clan_id) ?? null : null };
}

export async function readKwRoomAccess(id: string, userId: string | null) {
  if (!userId) return false;
  const { data, error } = await supabase.rpc('can_enter_kw', { _war: id, _user: userId });
  if (error) throw error;
  return data === true;
}

export async function readKwSpectators(id: string) {
  const { data, error } = await supabase.from('kw_participants').select('user_id,clan_id,role,status,nickname').eq('war_id', id).eq('status', 'accepted').eq('role', 'spectator');
  if (error) throw error;
  return data ?? [];
}