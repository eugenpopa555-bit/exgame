import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lookupAccount, lookupProfile } from "./ff.server";
import { refreshAffiliationBatch, refreshGameAccount, saveGameAccount } from "./clan-sync.server";
import { checkedRead } from './checked-read';

const clean = (s: unknown, max = 40) => String(s ?? "").trim().slice(0, max);
const uuid = (s: unknown) => {
  const v = clean(s, 36);
  if (!/^[0-9a-f-]{36}$/i.test(v)) throw new Error("invalid");
  return v;
};

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export type PublicPlayer = {
  id: string | null;
  uid: string | null;
  nickname: string | null;
  level: number | null;
  region: string | null;
  avatar: string | null;
  clanId: string | null;
  clanName: string | null;
  guildId?: string | null;
  clanStatus?: "known" | "none" | "unavailable";
  registered: boolean;
  prime?: number | null;
};

/** Public-safe projection only: never returns banned flags, sign-in data or private fields. */
async function publicRows(ids: string[]) {
  const db = await admin();
  if (!ids.length) return new Map<string, PublicPlayer>();
  const [ps, ms] = await Promise.all([
    checkedRead(db.from("profiles").select("id, ff_uid, ff_nickname, ff_level, ff_region, ff_guild_id, ff_clan_data, ff_status, avatar_url, banned").in("id", ids)),
    checkedRead(db.from("clan_members").select("user_id, clan_id, clans(name, guild_id)").in("user_id", ids).eq("status", "active")),
  ]);
  const map = new Map<string, PublicPlayer>();
  for (const p of ps ?? []) {
    if (p.banned) continue;
    const m = (ms ?? []).find((x) => x.user_id === p.id) as any;
    map.set(p.id, {
      id: p.id, uid: p.ff_uid, nickname: p.ff_nickname, level: p.ff_level, region: p.ff_region, avatar: p.avatar_url,
      // Retain app identity only when it matches the last verified game guild.
      clanId: p.ff_guild_id && p.ff_guild_id === m?.clans?.guild_id ? m.clan_id : null,
      clanName: p.ff_guild_id && p.ff_guild_id === m?.clans?.guild_id ? m.clans.name : (p.ff_clan_data as { name?: string } | null)?.name ?? null,
      guildId: p.ff_guild_id ?? null,
      clanStatus: p.ff_guild_id ? "known" : p.ff_status === "verified" ? "none" : "unavailable",
      registered: true,
    });
  }
  return map;
}

/** Fresh, minimal game affiliation for visible registered-player rows. No membership writes. */
export const playerGameClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: uuid(d.id) }))
  .handler(async ({ data }) => {
    const db = await admin();
    const initial = await checkedRead(db.from("profiles").select("ff_uid, banned").eq("id", data.id).maybeSingle());
    if (!initial?.ff_uid || initial.banned) return { status: "unavailable" as const, guildId: null, clanName: null };
    await refreshGameAccount(data.id);
    const { data: player, error } = await db.from("profiles").select("ff_status, ff_guild_id, ff_clan_data").eq("id", data.id).maybeSingle();
    if (error) throw error;
    return {
      status: player?.ff_status === "verified" ? "verified" as const : "unavailable" as const,
      guildId: player?.ff_guild_id ?? null,
      clanName: (player?.ff_clan_data as { name?: string } | null)?.name ?? null,
    };

  });

export const searchPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { q: string }) => ({ q: clean(d.q, 30) }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const q = data.q;
    if (/^\d{5,15}$/.test(q)) {
      const [p, me] = await Promise.all([
        checkedRead(db.from("profiles").select("id").eq("ff_uid", q).maybeSingle()),
        checkedRead(db.from("profiles").select("ff_region").eq("id", context.userId).single()),
      ]);
      const ff = await lookupAccount(me?.ff_region ?? "EU", q);
      const reg = p ? (await publicRows([p.id])).get(p.id) : undefined;
      if (!ff.data && !reg) return { results: [] as PublicPlayer[], ffDown: ff.status === "unavailable" };
      return {
        ffDown: !ff.data,
        results: [{
          id: reg?.id ?? null,
          uid: q,
          nickname: ff.data?.nickname ?? reg?.nickname ?? null,
          level: ff.data?.level ?? reg?.level ?? null,
          region: ff.data?.serverRegion ?? reg?.region ?? null,
          avatar: reg?.avatar ?? null,
          clanId: reg?.clanId ?? null,
          clanName: ff.data ? ff.data.clan?.name ?? null : reg?.clanName ?? null,
          guildId: ff.data ? ff.data.guildId : reg?.guildId ?? null,
          clanStatus: ff.data ? ff.data.guildId ? "known" : "none" : "unavailable",
          registered: !!reg,
          prime: ff.data?.prime ?? null,
        }],
      };
    }
    if (q.length < 2) return { results: [] as PublicPlayer[], ffDown: false };
    const safe = q.replace(/[%_\\,()]/g, "");
    const ps = await checkedRead(db.from("profiles").select("id").ilike("ff_nickname", `%${safe}%`).limit(10));
    const map = await publicRows((ps ?? []).map((p) => p.id));
    return { results: [...map.values()], ffDown: false };
  });

export const getPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: uuid(d.id) }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const player = (await publicRows([data.id])).get(data.id) ?? null;
    const { data: f, error: friendshipError } = await db
      .from("friendships")
      .select("id, requester_id, status")
      .or(`and(requester_id.eq.${context.userId},addressee_id.eq.${data.id}),and(requester_id.eq.${data.id},addressee_id.eq.${context.userId})`)
      .maybeSingle();
    if (friendshipError) throw friendshipError;
    return {
      player,
      self: data.id === context.userId,
      friendship: f ? { id: f.id, status: f.status as "pending" | "accepted" | "rejected", incoming: f.requester_id !== context.userId } : null,
    };
  });

export const sendFriendRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: uuid(d.id) }))
  .handler(async ({ data, context }) => {
    if (data.id === context.userId) return { ok: false as const, error: "invalid" };
    const db = await admin();
    const target = await checkedRead(db.from("profiles").select("id, banned").eq("id", data.id).maybeSingle());
    if (!target || target.banned) return { ok: false as const, error: "invalid" };
    const { data: existing, error: existingError } = await db
      .from("friendships")
      .select("id, status, requester_id")
      .or(`and(requester_id.eq.${context.userId},addressee_id.eq.${data.id}),and(requester_id.eq.${data.id},addressee_id.eq.${context.userId})`)
      .maybeSingle();
    if (existingError) throw existingError;
    const me = await checkedRead(db.from('profiles').select('ff_nickname').eq('id', context.userId).single());
    let fid: string;
    if (existing) {
      if (existing.status !== "rejected") return { ok: false as const, error: existing.status === "accepted" ? "already_friends" : "already_sent" };
      await checkedRead(db.from("friendships").update({ requester_id: context.userId, addressee_id: data.id, status: "pending", responded_at: null, created_at: new Date().toISOString() }).eq("id", existing.id));
      fid = existing.id;
    } else {
      const { data: row, error } = await db.from("friendships").insert({ requester_id: context.userId, addressee_id: data.id }).select("id").single();
      if (error || !row) return { ok: false as const, error: "failed" };
      fid = row.id;
    }
    await checkedRead(db.from("notifications").insert({ user_id: data.id, type: "friend_request", friendship_id: fid, actor_name: me?.ff_nickname ?? null }));
    return { ok: true as const };
  });

export const respondFriendRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { friendshipId: string; accept: boolean }) => ({ friendshipId: uuid(d.friendshipId), accept: !!d.accept }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const f = await checkedRead(db.from("friendships").select("*").eq("id", data.friendshipId).eq("addressee_id", context.userId).maybeSingle());
    if (!f || f.status !== "pending") return { ok: false as const, error: "invalid" };
    const me = await checkedRead(db.from("profiles").select("ff_nickname").eq("id", context.userId).single());
    await checkedRead(db.from("friendships").update({ status: data.accept ? "accepted" : "rejected", responded_at: new Date().toISOString() }).eq("id", f.id));
    await checkedRead(db.from("notifications").update({ read: true }).eq("friendship_id", f.id).eq("user_id", context.userId));
    await checkedRead(db.from("notifications").insert({ user_id: f.requester_id, type: data.accept ? "friend_accepted" : "friend_rejected", actor_name: me?.ff_nickname ?? null }));
    return { ok: true as const };
  });

// Full Free Fire profile (ranks + BR career stats) straight from the provider, 30-min cached server-side.
// CS career stats are not offered by the provider (HTTP 403) — cs is always null, never faked.
export const ffProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { uid?: string | null; userId?: string | null; friendshipId?: string | null; region?: string | null }) => ({
    uid: d.uid ? clean(d.uid, 15) : null,
    userId: d.userId ? uuid(d.userId) : null,
    friendshipId: d.friendshipId ? uuid(d.friendshipId) : null,
    region: d.region ? clean(d.region, 4) : null,
  }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    let uid = data.uid && /^\d{5,15}$/.test(data.uid) ? data.uid : null;
    let region: string | null = data.region;
    // Resolve the target identity: by app user, by friendship (the other participant), or raw FF UID.
    let targetUserId = data.userId;
    if (!targetUserId && data.friendshipId) {
      const f = await checkedRead(db.from("friendships").select("requester_id, addressee_id").eq("id", data.friendshipId).maybeSingle());
      if (f) targetUserId = f.requester_id === context.userId ? f.addressee_id : f.requester_id;
    }
    if (targetUserId) {
      const p = await checkedRead(db.from("profiles").select("ff_uid, ff_region, banned").eq("id", targetUserId).maybeSingle());
      if (!p || p.banned) return { status: "unavailable" as const, account: null, br: null, cs: null, fetchedAt: null, registered: false, avatar: null, banner: null, badges: null, appClan: null };
      uid = uid || p.ff_uid;
      region = region || p.ff_region;
    }
    if (!uid) return { status: "unavailable" as const, account: null, br: null, cs: null, fetchedAt: null, registered: false, avatar: null, banner: null, badges: null, appClan: null };
    // Registration is app identity, not provider data or a roster snapshot.
    // Resolve it on every open, even when the Free Fire profile is cached/unavailable.
    const { data: registeredPlayer, error } = await db.from("profiles").select("id, avatar_url, banner_path").eq("ff_uid", uid).eq("banned", false).maybeSingle();
    if (error) throw error;
    if (!region) {
      const me = await checkedRead(db.from("profiles").select("ff_region").eq("id", context.userId).single());
      region = me?.ff_region ?? "EU";
    }
    const checkedAt = new Date().toISOString();
    // lookupProfile refreshes its account independently of cached career statistics.
    const res = await lookupProfile(region, uid);
    if (registeredPlayer && res.account) await saveGameAccount(registeredPlayer.id, uid, res.account, checkedAt);
    const guildId = res.account?.guildId;
    const appClan = guildId ? await checkedRead(context.supabase.from("clans").select("id, guild_id, name, member_num, capacity").eq("guild_id", guildId).eq("status", "approved").maybeSingle()) : null;
    // Timed badges from the entry box are display-only; a failed read hides them instead of breaking the profile.
    const badgeRows = registeredPlayer ? (await db.from("player_badges").select("kind").eq("user_id", registeredPlayer.id).gt("expires_at", checkedAt)).data : null;
    const badges = badgeRows?.length ? { verified: badgeRows.some((row) => row.kind === "verified"), vip: badgeRows.some((row) => row.kind === "vip") } : null;
    return { ...res, uid, registered: !!registeredPlayer, avatar: registeredPlayer?.avatar_url ?? null, banner: registeredPlayer?.banner_path ?? null, badges, appClan };
  });

/** Registered EX GAMING players (public projection), newest first; used by the Clans → Players tab. */
export const listExPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const db = await admin();
    const ps = await checkedRead(db.from("profiles").select("id").not("ff_uid", "is", null).eq("banned", false).order("created_at", { ascending: false }).limit(200));
    const map = await publicRows((ps ?? []).map((p) => p.id));
    return { players: [...map.values()] };
  });

/** Active EX members of a caller-visible clan; private profile rows stay closed. */
export const listClanPlayers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string }) => ({ clanId: uuid(d.clanId) }))
  .handler(async ({ data, context }) => {
    const { data: clan, error: clanError } = await context.supabase.from("clans")
      .select("id, name, leader_id, captain_id, guild_id").eq("id", data.clanId).maybeSingle();
    if (clanError) throw clanError;
    if (!clan) throw new Error("Clan unavailable");
    const db = await admin();
    const { data: members, error } = await db.from("clan_members")
      .select("user_id").eq("clan_id", clan.id).eq("status", "active")
      .order("created_at", { ascending: true });
    if (error) throw error;
    const ids = (members ?? []).map((m) => m.user_id);
    // Hide players whose verified Free Fire account has left this clan's guild.
    const profs = ids.length ? await checkedRead(db.from("profiles").select("id, ff_checked_at, ff_guild_id").in("id", ids)) : [];
    const left = new Set((profs ?? []).filter(p => !p.ff_checked_at || p.ff_guild_id !== clan.guild_id).map(p => p.id));
    const players = await publicRows(ids.filter((id) => !left.has(id)));
    return { players: [...players.values()], leaderId: [...players.values()].find(p => p.uid === clan.captain_id)?.id ?? null, guildId: clan.guild_id as string };
  });

/**
 * Return saved verified counts without waiting for the game provider.
 * A separate refresh checks account affiliation only, never career statistics.
 */
export const clanMemberCounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d?: { refresh?: boolean }) => ({ refresh: d?.refresh === true }))
  .handler(async ({ data, context }) => {
    if (data.refresh) await refreshAffiliationBatch();
    const db = await admin();
    const [{ data: rows, error }, { data: stale, error: staleError }] = await Promise.all([
      context.supabase.rpc("clan_member_counts"),
      db.from("profiles").select("id").eq("banned", false).not("ff_uid", "is", null)
        .or(`ff_sync_after.is.null,ff_sync_after.lte.${new Date().toISOString()}`).limit(1),
    ]);
    if (error) throw error;
    if (staleError) throw staleError;
    const counts: Record<string, number> = {};
    for (const row of rows ?? []) counts[row.clan_id] = Number(row.members);
    return { counts, needsRefresh: !!stale?.length };

  });

async function friendIdsOf(db: any, userId: string) {
  const { data, error } = await db.from("friendships").select("requester_id, addressee_id").eq("status", "accepted").or(`requester_id.eq.${userId},addressee_id.eq.${userId}`).limit(1000);
  if (error) throw error;
  return new Set<string>((data ?? []).map((f: any) => (f.requester_id === userId ? f.addressee_id : f.requester_id)));
}

export type SearchMeta = { mutual: number; online: boolean; friendship: "none" | "accepted" | "sent" | "incoming"; friendshipId: string | null; self: boolean; following: boolean };

/** Search-row extras for registered players: mutual friends count, online flag and friendship state with the caller. */
export const playerSearchMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { ids: string[] }) => ({ ids: (Array.isArray(d.ids) ? d.ids : []).slice(0, 10).map(uuid) }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const me = context.userId;
    const out: Record<string, SearchMeta> = {};
    if (!data.ids.length) return { meta: out };
    const mine = await friendIdsOf(db, me);
    const since = new Date(Date.now() - 90_000).toISOString();
    const [{ data: online, error: onlineError }, { data: fs, error: friendshipError }] = await Promise.all([
      db.from("app_online_sessions").select("user_id").in("user_id", data.ids).gt("seen_at", since),
      db.from("friendships").select("id, requester_id, addressee_id, status").or(`requester_id.eq.${me},addressee_id.eq.${me}`).in("status", ["pending", "accepted"]),
    ]);
    if (onlineError) throw onlineError;
    if (friendshipError) throw friendshipError;
    const on = new Set((online ?? []).map((o: any) => o.user_id));
    const fol = await checkedRead(db.from("player_follows").select("followed_id").eq("follower_id", me).in("followed_id", data.ids));
    const followed = new Set((fol ?? []).map((r: any) => r.followed_id));
    for (const id of data.ids) {
      const theirs = await friendIdsOf(db, id);
      let mutual = 0;
      for (const x of theirs) if (x !== me && mine.has(x)) mutual++;
      const f = (fs ?? []).find((r: any) => (r.requester_id === id || r.addressee_id === id) && id !== me);
      out[id] = {
        mutual, online: on.has(id), following: followed.has(id), self: id === me, friendshipId: f?.id ?? null,
        friendship: !f ? "none" : f.status === "accepted" ? "accepted" : f.requester_id === me ? "sent" : "incoming",
      };
    }
    return { meta: out };
  });

/** Players who are friends with both the caller and the target (public projection only). */
export const mutualFriends = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string }) => ({ id: uuid(d.id) }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const [mine, theirs] = await Promise.all([friendIdsOf(db, context.userId), friendIdsOf(db, data.id)]);
    const ids = [...theirs].filter((x) => x !== context.userId && mine.has(x)).slice(0, 100);
    const map = await publicRows(ids);
    return { players: [...map.values()] };
  });

export type WheelWinner = { id: string; spunAt: string; diamonds: number; player: PublicPlayer; game: "wheel" | "demo-race" | "diamond-race" | "ex-runner" | "ex-jump" | "ex-dash" | "ex-swing" | "ex-puzzle"; opponents: string[] };

/** Recent lucky-wheel winners (diamonds > 0) with the public player projection only. */
export const listWheelWinners = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const db = await admin();
    const { data, error } = await db.from("game_prizes").select("id, user_id, game, created_at, diamonds, source_key")
      .is('prize_label',null).in('game',['lucky-wheel','diamond-racing','ex-runner','ex-jump','ex-dash','ex-swing','ex-puzzle']).gt("diamonds", 0).order("created_at", { ascending: false }).limit(80);
    if (error) throw error;
    // Only identity/result summaries leave this boundary; private race photos and rosters do not.
    const [{ data: races, error: raceError }, { data: rewards, error: rewardError }] = await Promise.all([
      db.from("race_results").select("id, winner_id, created_at, players").order("created_at", { ascending: false }).limit(40),
      db.from("game_reward_orders").select("id, user_id, diamonds, updated_at").eq("game", "diamond-racing").eq("status", "delivered").order("updated_at", { ascending: false }).limit(40),
    ]);
    if (raceError) throw raceError;
    if (rewardError) throw rewardError;
    // The owner's autopilot wins are private: they never reach the public winners list.
    const { data: auto, error: autoError } = await db.from("swing_sessions").select("id").eq("autopilot", true).limit(500);
    if (autoError) throw autoError;
    const hiddenKeys = new Set((auto ?? []).map((a) => `swing:${a.id}`));
    const rows = await publicRows([...new Set([...(data ?? []).map((r) => r.user_id), ...(races ?? []).map((r) => r.winner_id), ...(rewards ?? []).map((r) => r.user_id)])]);
    const winners: WheelWinner[] = [];
    for (const r of data ?? []) { if (hiddenKeys.has(r.source_key ?? '')) continue; const p = rows.get(r.user_id); if (p) winners.push({ id: `prize:${r.id}`, spunAt: r.created_at, diamonds: r.diamonds, player: p, game: r.game === "lucky-wheel" ? "wheel" : r.game === "ex-runner" ? "ex-runner" : r.game === "ex-jump" ? "ex-jump" : r.game === "ex-dash" ? "ex-dash" : r.game === "ex-swing" ? "ex-swing" : r.game === "ex-puzzle" ? "ex-puzzle" : "diamond-race", opponents: [] }); }
    for (const r of races ?? []) {
      const p = rows.get(r.winner_id);
      const opponents = Array.isArray(r.players) ? r.players.flatMap((v) => v && typeof v === "object" && !Array.isArray(v) && v['user_id'] !== r.winner_id && typeof v['nickname'] === "string" ? [clean(v['nickname'])] : []) : [];
      if (p) winners.push({ id: `race:${r.id}`, spunAt: r.created_at, diamonds: 0, player: p, game: "demo-race", opponents });
    }
    for (const r of rewards ?? []) { const p = rows.get(r.user_id); if (p) winners.push({ id: `reward:${r.id}`, spunAt: r.updated_at, diamonds: r.diamonds, player: p, game: "diamond-race", opponents: [] }); }
    return { winners: winners.sort((a, b) => Date.parse(b.spunAt) - Date.parse(a.spunAt)).slice(0, 80) };
  });
