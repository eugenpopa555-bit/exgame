import { lookupProfile } from './ff.server';
import { totals } from './ff-profile-stats';
import { FF_MISSIONS, MISSION_COINS, exMissionsFor, ffProgress, groupDone, type ExMissionKind, type Mission, type MissionGroup, type MissionsStatus } from './missions';

/** The game statistics are read again at most this often, and never after the Free Fire group was paid. */
const FF_REFRESH_MS = 10 * 60_000;
const EX_KINDS: readonly ExMissionKind[] = ['videos', 'stories', 'likes', 'friends', 'comments', 'follows'];
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null);

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

/** Lifetime Battle Royale kills and matches from the provider; null when it cannot be read. */
async function gameTotals(region: string | null, uid: string | null): Promise<{ kills: number; games: number } | null> {
  if (!region || !uid) return null;
  try {
    const profile = await lookupProfile(region, uid);
    if (profile.status !== 'verified' || !profile.br) return null;
    const sum = totals([profile.br.solo, profile.br.duo, profile.br.squad]);
    return sum.eliminations === null || sum.games === null ? null : { kills: sum.eliminations, games: sum.games };
  } catch { return null; }
}

/** Today's missions with the caller's real progress; every number comes from the database or the game provider. */
export async function readMissions(userId: string): Promise<MissionsStatus> {
  const db = await admin();
  const counted = await db.rpc('mission_counts', { _user: userId });
  if (counted.error || !counted.data || typeof counted.data !== 'object') throw new Error('Missions unavailable');
  const counts = counted.data as Record<string, unknown>;
  const day = typeof counts['day'] === 'string' ? counts['day'] : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Missions unavailable');

  const [profile, saved] = await Promise.all([
    db.from('profiles').select('ff_region, ff_uid, banned').eq('id', userId).maybeSingle(),
    db.from('mission_days').select('*').eq('user_id', userId).eq('day', day).maybeSingle(),
  ]);
  if (profile.error || !profile.data || profile.data.banned) throw new Error('Unauthorized');
  let row = saved.data;
  const stale = !row?.ff_checked_at || Date.now() - new Date(row.ff_checked_at).getTime() > FF_REFRESH_MS;
  if (!row?.ff_claimed_at && (stale || row?.ff_kills_base === null || row?.ff_kills_base === undefined)) {
    const now = await gameTotals(profile.data.ff_region, profile.data.ff_uid);
    if (now) {
      const next = {
        user_id: userId, day,
        // The first reading of the day is the starting line; it is never moved afterwards.
        ff_kills_base: row?.ff_kills_base ?? now.kills, ff_games_base: row?.ff_games_base ?? now.games,
        ff_kills: now.kills, ff_games: now.games, ff_checked_at: new Date().toISOString(),
      };
      const written = await db.from('mission_days').upsert(next, { onConflict: 'user_id,day' }).select('*').maybeSingle();
      if (!written.error && written.data) row = written.data;
    }
  }

  const ff: Mission[] = FF_MISSIONS.map((plan) => ({
    ...plan,
    progress: plan.kind === 'kills' ? ffProgress(row?.ff_kills_base, row?.ff_kills) : ffProgress(row?.ff_games_base, row?.ff_games),
  }));
  const ex: Mission[] = exMissionsFor(day).map((plan) => ({ ...plan, progress: EX_KINDS.includes(plan.kind as ExMissionKind) ? whole(counts[plan.kind]) : null }));
  return { day, ff: { missions: ff, claimed: !!row?.ff_claimed_at }, ex: { missions: ex, claimed: !!row?.ex_claimed_at }, coins: { ...MISSION_COINS } };
}

export type MissionClaim = { ok: true; coins: number; balance: number; status: MissionsStatus } | { ok: false; reason: 'not-ready' | 'claimed'; status: MissionsStatus };

/** Pays a group only after the server has seen every mission of it finished; the database pays it once a day. */
export async function claimMissions(userId: string, group: MissionGroup): Promise<MissionClaim> {
  const status = await readMissions(userId);
  const part = status[group];
  if (part.claimed) return { ok: false, reason: 'claimed', status };
  if (!groupDone(part.missions)) return { ok: false, reason: 'not-ready', status };
  const db = await admin();
  const paid = await db.rpc('mission_pay', { _user: userId, _group: group, _coins: MISSION_COINS[group] });
  if (paid.error) throw new Error('Claim unavailable');
  const done: MissionsStatus = { ...status, [group]: { ...part, claimed: true } };
  if (typeof paid.data !== 'number') return { ok: false, reason: 'claimed', status: done };
  return { ok: true, coins: MISSION_COINS[group], balance: paid.data, status: done };
}
