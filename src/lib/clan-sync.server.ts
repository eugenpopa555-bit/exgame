import { lookupAccount, lookupGuild, type FfAccountFull } from './ff.server';
import type { Database } from '@/integrations/supabase/types';

async function database() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

/** A verified account write and its member/leader changes commit together. */
export async function saveGameAccount(userId: string, uid: string, account: FfAccountFull, checkedAt = new Date().toISOString()) {
  const db = await database();
  const args = {
    _user: userId, _uid: uid, _nickname: account.nickname, _level: account.level,
    _guild_id: account.guildId, _guild: account.clan, _checked_at: checkedAt,
  };
  // Generated PostgreSQL function Args omit nullable parameters; retain actual nulls.
  const { error } = await db.rpc('save_verified_game_account', args as Database['public']['Functions']['save_verified_game_account']['Args']);
  if (error) throw error;
}

export async function refreshGameAccount(userId: string, force = false) {
  const db = await database();
  const { data: claims, error } = await db.rpc('claim_game_affiliations', { _user: userId, _limit: 1, _force: force });
  if (error) throw error;
  const claimsList = claims as unknown as { id: string; ff_uid: string; ff_region: string | null }[] | null;
  const player = claimsList?.[0];
  if (!player) return { cached: true, result: null };
  const checkedAt = new Date().toISOString();
  const result = await lookupAccount(player.ff_region ?? 'EU', player.ff_uid);
  if (result.data) await saveGameAccount(player.id, player.ff_uid, result.data, checkedAt);
  else {
    const { error: updateError } = await db.from('profiles').update({ ff_status: 'unavailable' }).eq('id', player.id).eq('ff_uid', player.ff_uid);
    if (updateError) throw updateError;
  }
  return { cached: false, result };
}

export async function refreshAffiliationBatch(limit = 6) {
  const db = await database();
  const { data, error } = await db.rpc('claim_game_affiliations', { _limit: Math.min(6, limit), _force: false });
  if (error) throw error;
  const players = data as unknown as { id: string; ff_uid: string; ff_region: string | null }[] | null;
  // No more than six outbound operations in flight on the published runtime.
  const results = await Promise.all((players ?? []).map(async (p) => {
    const at = new Date().toISOString();
    const account = await lookupAccount(p.ff_region ?? 'EU', p.ff_uid);
    if (account.data) { await saveGameAccount(p.id, p.ff_uid, account.data, at); return true; }
    await db.from('profiles').update({ ff_status: 'unavailable' }).eq('id', p.id).eq('ff_uid', p.ff_uid);
    return false;
  }));
  return { checked: results.length, verified: results.filter(Boolean).length };
}

/** Use current captain or any verified guild member as fallback, never just the founder. */
export async function syncGameClan(clanId: string, force = false) {
  const db = await database();
  const { data: c, error: clanError } = await db.from('clans').select('id, region, guild_id, captain_id, api_status, api_checked_at, points').eq('id', clanId).maybeSingle();
  if (clanError) throw new Error('Clan read unavailable');
  if (!c) return { status: 'unavailable' as const, guildApi: 'offline' as const, points: null as number | null };
  if (!force && c.api_checked_at && Date.now() - new Date(c.api_checked_at).getTime() < 5 * 60_000) {
    return { status: c.api_status === 'verified' ? 'verified' as const : 'unavailable' as const, guildApi: 'offline' as const, points: c.points };
  }
  const { data: members, error: membersError } = await db.from('profiles').select('ff_uid').eq('ff_guild_id', c.guild_id).eq('banned', false).not('ff_uid', 'is', null).limit(2);
  if (membersError) throw new Error('Clan members unavailable');
  let result = await lookupGuild(c.region, c.guild_id, c.captain_id ?? members?.[0]?.ff_uid);
  if (!result.data) {
    const member = members?.find(p => p.ff_uid !== c.captain_id);
    if (member?.ff_uid) {
      const account = await lookupAccount(c.region, member.ff_uid);
      if (account.data?.clan?.id === c.guild_id) result = { status: 'verified', data: { ...account.data.clan, weeklyPoints: null }, source: 'captain', guildApi: 'offline' };
    }
  }
  const now = new Date().toISOString();
  const { error } = await db.from('clans').update(result.data ? {
    name: result.data.name, level: result.data.level, member_num: result.data.memberNum, capacity: result.data.capacity,
    ...(result.data.captainId ? { captain_id: result.data.captainId } : {}),
    api_status: 'verified', api_checked_at: now,
    ...(result.data.weeklyPoints != null ? { points: result.data.weeklyPoints, points_status: 'verified', points_updated_at: now } : {}),
  } : { api_status: 'unavailable', api_checked_at: now }).eq('id', c.id);
  if (error) throw error;
  return { status: result.status, guildApi: result.guildApi, points: result.data?.weeklyPoints ?? null };
}