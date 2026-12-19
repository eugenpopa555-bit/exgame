import { createServerFn } from "@tanstack/react-start";
import { allowAction, callerKey } from './rate-limit.server';
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lookupAccount, lookupGuild, lookupProfile } from "./ff.server";
import { canRegisterGameClan, verifiedClanRank } from "./clan-rules";
import { defaultAvatarPath, type AvatarChoice } from "./default-avatars";
import { refreshGameAccount, saveGameAccount, syncGameClan } from "./clan-sync.server";
import { seasonInput } from './season';
import { newWarStatus } from './kw-entry';

const clean = (s: unknown, max = 40) => String(s ?? "").trim().slice(0, max);
const region = (s: unknown) => clean(s, 6).toUpperCase().replace(/[^A-Z]/g, "");
const digits = (s: unknown) => clean(s, 20).replace(/\D/g, "");

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

async function requireAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "superadmin" });
  if (!data) throw new Error("forbidden");
}

async function audit(adminId: string, action: string, target: string | null, details: unknown) {
  const db = await admin();
  await db.from("audit_logs").insert({ admin_id: adminId, action, target, details: details as any });
}

export const getServerTime = createServerFn({ method: "GET" }).handler(async () => ({ now: new Date().toISOString() }));

export const linkFfAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { region: string; uid: string }) => ({ region: region(d.region), uid: digits(d.uid) }))
  .handler(async ({ data, context }) => {
    if (!data.region || data.uid.length < 5) return { ok: false as const, error: "invalid" };
    const db = await admin();
    const { data: taken } = await db.from("profiles").select("id").eq("ff_region", data.region).eq("ff_uid", data.uid).neq("id", context.userId).maybeSingle();
    if (taken) return { ok: false as const, error: "uid_taken" };
    const r = await lookupAccount(data.region, data.uid);
    await db
      .from("profiles")
      .update({
        ff_region: data.region,
        ff_uid: data.uid,
        ff_nickname: r.data?.nickname ?? null,
        ff_level: r.data?.level ?? null,
        ff_guild_id: r.data?.guildId ?? null,
        ff_status: r.status,
        ff_checked_at: new Date().toISOString(),
      })
      .eq("id", context.userId);
    return { ok: true as const, status: r.status, data: r.data };
  });

export const previewGuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { region: string; guildId: string }) => ({ region: region(d.region), guildId: digits(d.guildId) }))
  .handler(async ({ data, context }) => {
    if (!data.region || data.guildId.length < 4) return { status: "unavailable" as const, data: null };
    const db = await admin();
    const { data: me } = await db.from("profiles").select("ff_uid").eq("id", context.userId).single();
    return lookupGuild(data.region, data.guildId, me?.ff_uid);
  });

export const applyClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { region: string; guildId: string; note?: string }) => ({
    region: region(d.region),
    guildId: digits(d.guildId),
    note: clean(d.note, 500),
  }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: me } = await db.from("profiles").select("ff_uid, banned").eq("id", context.userId).single();
    if (!me?.ff_uid) return { ok: false as const, error: "link_uid_first" };
    if (me.banned) return { ok: false as const, error: "banned" };
    if (!data.region || data.guildId.length < 4) return { ok: false as const, error: "invalid" };
    const { data: existing } = await db.from("clans").select("id, status").eq("region", data.region).eq("guild_id", data.guildId).maybeSingle();
    if (existing && existing.status !== "rejected") return { ok: false as const, error: "clan_exists" };
    const g = await lookupGuild(data.region, data.guildId, me.ff_uid);
    if (!g.data || g.data.captainId !== me.ff_uid) return { ok: false as const, error: g.data ? "not_captain" : "unavailable" };
    const row = {
      region: data.region,
      guild_id: data.guildId,
      name: g.data?.name ?? null,
      level: g.data?.level ?? null,
      member_num: g.data?.memberNum ?? null,
      capacity: g.data?.capacity ?? null,
      captain_id: g.data?.captainId ?? null,
      captain_match: g.data?.captainId ? g.data.captainId === me.ff_uid : null,
      api_status: g.status,
      api_checked_at: new Date().toISOString(),
      leader_id: context.userId,
      leader_note: data.note || null,
      status: "pending" as const,
    };
    const res = existing ? await db.from("clans").update(row).eq("id", existing.id) : await db.from("clans").insert(row);
    if (res.error) return { ok: false as const, error: "failed" };
    return { ok: true as const, apiStatus: g.status };
  });

async function canManage(ctx: { supabase: any; userId: string }, clanId: string) {
  await refreshGameAccount(ctx.userId);
  const db = await admin();
  const { data: c } = await db.from("clans").select("leader_id, status").eq("id", clanId).single();
  if (c?.leader_id === ctx.userId && c.status === "approved") {
    await syncClan(clanId);
    const { data: allowed } = await ctx.supabase.rpc("is_clan_leader", { _clan: clanId, _user: ctx.userId });
    if (allowed) return true;
  }
  const { data: isAdmin } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "superadmin" });
  return !!isAdmin;
}

export const createInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string; days: number }) => ({ clanId: clean(d.clanId, 40), days: Math.min(30, Math.max(1, Number(d.days) || 7)) }))
  .handler(async ({ data, context }) => {
    if (!(await canManage(context, data.clanId))) throw new Error("forbidden");
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const db = await admin();
    await db.from("clan_invites").insert({
      clan_id: data.clanId,
      token,
      created_by: context.userId,
      expires_at: new Date(Date.now() + data.days * 86400000).toISOString(),
    });
    return { token };
  });

export const revokeInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; clanId: string }) => ({ id: clean(d.id), clanId: clean(d.clanId) }))
  .handler(async ({ data, context }) => {
    if (!(await canManage(context, data.clanId))) throw new Error("forbidden");
    const db = await admin();
    await db.from("clan_invites").update({ revoked: true }).eq("id", data.id).eq("clan_id", data.clanId);
    return { ok: true };
  });

export const inviteInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { token: string }) => ({ token: clean(d.token, 64) }))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: inv } = await db.from("clan_invites").select("clan_id, expires_at, revoked").eq("token", data.token).maybeSingle();
    if (!inv || inv.revoked || new Date(inv.expires_at) < new Date()) return { valid: false as const };
    const { data: c } = await db.from("clans").select("id, name, guild_id, region, status, logo_url").eq("id", inv.clan_id).single();
    if (!c || c.status !== "approved") return { valid: false as const };
    return { valid: true as const, clan: c };
  });

export const joinInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { token: string }) => ({ token: clean(d.token, 64) }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: inv } = await db.from("clan_invites").select("clan_id, expires_at, revoked").eq("token", data.token).maybeSingle();
    if (!inv || inv.revoked || new Date(inv.expires_at) < new Date()) return { ok: false as const, error: "invite_invalid" };
    const { data: me } = await db.from("profiles").select("ff_uid, ff_guild_id, ff_status, banned").eq("id", context.userId).single();
    if (!me?.ff_uid) return { ok: false as const, error: "link_uid_first" };
    if (me.banned) return { ok: false as const, error: "banned" };
    const { data: c } = await db.from("clans").select("id, guild_id, status, require_leader_approval").eq("id", inv.clan_id).single();
    if (!c || c.status !== "approved") return { ok: false as const, error: "invite_invalid" };
    const g = await checkGuildMembership(context.userId, c.guild_id);
    if (g === "not_in_clan" || g === "unavailable") return { ok: false as const, error: g };
    const { data: active } = await db.from("clan_members").select("clan_id").eq("user_id", context.userId).eq("status", "active").maybeSingle();
    return active?.clan_id === c.id ? { ok: true as const, status: "active" as const } : { ok: false as const, error: "not_in_clan" };

  });

export const setMemberStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string; userId: string; status: "active" | "removed" }) => ({
    clanId: clean(d.clanId),
    userId: clean(d.userId),
    status: d.status === "active" ? ("active" as const) : ("removed" as const),
  }))
  .handler(async ({ data, context }) => {
    if (!(await canManage(context, data.clanId))) throw new Error("forbidden");
    // Legacy clients cannot remove a real game member or forge an app membership.
    const db = await admin();
    const { data: guild } = await db.from("clans").select("guild_id").eq("id", data.clanId).single();
    if (!guild) return { ok: false as const, error: "not_in_clan" };
    const actual = await checkGuildMembership(data.userId, guild.guild_id);
    return { ok: actual === "ok" && data.status === "active", error: "game_managed" };

  });

/** Clan leader (or superadmin) sets an in-clan rank for a member. */
export const setMemberRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string; userId: string; role: string }) => ({
    clanId: clean(d.clanId),
    userId: clean(d.userId),
    role: (["member", "officer", "coleader"].includes(d.role) ? d.role : "member") as "member" | "officer" | "coleader",
  }))
  .handler(async ({ data, context }) => {
    if (!(await canManage(context, data.clanId))) throw new Error("forbidden");
    const db = await admin();
    const { data: c } = await db.from("clans").select("guild_id, captain_id").eq("id", data.clanId).single();
    const { data: p } = await db.from("profiles").select("ff_uid").eq("id", data.userId).single();
    if (!c || !p?.ff_uid) throw new Error("forbidden");
    // The provider has no verified officer/co-leader field; never forge a game role.
    const role = verifiedClanRank(p.ff_uid, c.captain_id);
    if (data.role !== role) return { ok: false as const, error: "role_unavailable" };
    await db.from("clan_members").update({ role }).eq("clan_id", data.clanId).eq("user_id", data.userId).eq("status", "active");
    return { ok: true as const };
  });

export const leaveClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await refreshGameAccount(context.userId, true);
    return { ok: false as const, error: "game_managed" };

  });

// ---------- Admin ----------

export const adminSetClanStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string; status: "approved" | "rejected" | "suspended" | "pending" }) => ({
    clanId: clean(d.clanId),
    status: (["approved", "rejected", "suspended", "pending"].includes(d.status) ? d.status : "pending") as
      | "approved"
      | "rejected"
      | "suspended"
      | "pending",
  }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: c } = await db.from("clans").select("id, leader_id").eq("id", data.clanId).single();
    if (!c) throw new Error("not_found");
    await db.from("clans").update({ status: data.status }).eq("id", c.id);
    await audit(context.userId, "clan_status", c.id, { status: data.status });
    return { ok: true };
  });

const syncClan = syncGameClan;

// Cached, caller-bound affiliation refresh; verified saves reconcile all access atomically.
export const refreshMyFf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { force?: boolean } | undefined) => ({ force: !!d?.force }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: me } = await db.from("profiles").select("ff_uid, banned").eq("id", context.userId).single();
    if (!me?.ff_uid || me.banned) return { ok: false as const, error: "no_uid" };
    const refreshed = await refreshGameAccount(context.userId, data.force);
    const { data: current } = await db.from("profiles").select("ff_status").eq("id", context.userId).single();
    return { ok: true as const, cached: refreshed.cached, status: refreshed.result?.status ?? current?.ff_status ?? "unavailable", serverRegion: refreshed.result?.data?.serverRegion ?? null, clan: null as Awaited<ReturnType<typeof syncClan>> | null };
  });

export const adminSyncClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string }) => ({ clanId: clean(d.clanId) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: c } = await db.from("clans").select("id, region, guild_id, leader_id").eq("id", data.clanId).single();
    if (!c) throw new Error("not_found");
    const g = await syncClan(c.id, true);
    await audit(context.userId, "clan_sync", c.id, { status: g.status });
    return { status: g.status };
  });

export const adminSaveRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (d: { id?: string; title_ro: string; title_ru: string; prize_diamonds: number; starts_at: string; ends_at: string; timezone: string; status: string }) => d,
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const s = new Date(data.starts_at);
    const e = new Date(data.ends_at);
    const prize = Math.round(Number(data.prize_diamonds));
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s || !(prize > 0)) return { ok: false as const, error: "invalid" };
    const row = {
      title_ro: clean(data.title_ro, 120),
      title_ru: clean(data.title_ru, 120),
      prize_diamonds: prize,
      starts_at: s.toISOString(),
      ends_at: e.toISOString(),
      timezone: clean(data.timezone, 60) || "Europe/Chisinau",
      status: ["active", "stopped", "ended"].includes(data.status) ? data.status : "active",
    };
    const db = await admin();
    const res = data.id ? await db.from("rounds").update(row).eq("id", data.id) : await db.from("rounds").insert(row);
    if (res.error) return { ok: false as const, error: "failed" };
    await audit(context.userId, data.id ? "round_update" : "round_create", data.id ?? null, row);
    return { ok: true as const };
  });

export const adminConfirmWinner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { roundId: string; clanId: string }) => ({ roundId: clean(d.roundId), clanId: clean(d.clanId) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: r } = await db.from("rounds").select("*").eq("id", data.roundId).single();
    const { data: c } = await db.from("clans").select("id, points, points_status, status").eq("id", data.clanId).single();
    if (!r || !c || c.status !== "approved") return { ok: false as const, error: "invalid" };
    await db.from("winners").insert({
      round_id: r.id,
      clan_id: c.id,
      points: c.points_status === "verified" ? c.points : null,
      prize_diamonds: r.prize_diamonds,
      period_start: r.starts_at,
      period_end: r.ends_at,
      status: "confirmed",
      confirmed_at: new Date().toISOString(),
    });
    await db.from("rounds").update({ status: "ended" }).eq("id", r.id);
    await audit(context.userId, "winner_confirm", c.id, { round: r.id });
    return { ok: true as const };
  });

export const adminSetWinnerStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; status: "pending" | "confirmed" | "delivered" }) => ({
    id: clean(d.id),
    status: (["pending", "confirmed", "delivered"].includes(d.status) ? d.status : "confirmed") as "pending" | "confirmed" | "delivered",
  }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    await db.from("winners").update({ status: data.status }).eq("id", data.id);
    await audit(context.userId, "winner_status", data.id, { status: data.status });
    return { ok: true };
  });

export const adminSetSeason = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator(seasonInput)
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: saved, error } = await db.from('site_settings').update({ winter_enabled: data.enabled, updated_at: new Date().toISOString() }).eq('id', 1).select('winter_enabled').single();
    if (error || !saved) throw new Error('Season could not be saved');
    await audit(context.userId, 'season_update', null, { winter_enabled: saved.winter_enabled });
    return saved;
  });

export const adminSetMaintenance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { enabled: boolean }) => {
    if (typeof d.enabled !== 'boolean') throw new Error('invalid');
    return { enabled: d.enabled };
  })
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: saved, error } = await db.from('site_settings').update({ maintenance_enabled: data.enabled, updated_at: new Date().toISOString() }).eq('id', 1).select('maintenance_enabled').single();
    if (error || !saved) throw new Error('Setarea nu a fost salvată');
    await audit(context.userId, 'maintenance_update', null, saved);
    return saved;
  });

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { rules_ro: string; rules_ru: string; announcement_ro: string; announcement_ru: string }) => ({
    rules_ro: clean(d.rules_ro, 8000),
    rules_ru: clean(d.rules_ru, 8000),
    announcement_ro: clean(d.announcement_ro, 500),
    announcement_ru: clean(d.announcement_ru, 500),
  }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    await db.from("site_settings").update({ ...data, updated_at: new Date().toISOString() }).eq("id", 1);
    await audit(context.userId, "settings_update", null, null);
    return { ok: true };
  });

export const adminSetHero = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { path: string | null; width?: number; height?: number }) => ({
    path: d.path ? clean(d.path, 200) : null,
    width: d.path ? Math.round(Number(d.width)) || null : null,
    height: d.path ? Math.round(Number(d.height)) || null : null,
  }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (data.path && !/^hero\/[\w-]+\.(webp|gif)$/.test(data.path)) return { ok: false as const };
    const db = await admin();
    await db
      .from("site_settings")
      .update({ hero_image_path: data.path, hero_width: data.width, hero_height: data.height, updated_at: new Date().toISOString() })
      .eq("id", 1);
    await audit(context.userId, "hero_update", data.path, null);
    return { ok: true as const };
  });

export const adminBanUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { userId: string; banned: boolean }) => ({ userId: clean(d.userId), banned: !!d.banned }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (data.userId === context.userId) throw new Error("forbidden");
    const db = await admin();
    await db.from("profiles").update({ banned: data.banned }).eq("id", data.userId);
    await audit(context.userId, data.banned ? "user_ban" : "user_unban", data.userId, null);
    return { ok: true };
  });

// ---------- Free Fire ID accounts (no email shown to the player) ----------

const playerEmail = (uid: string) => `ff${uid}@players.exgaming.app`;

async function notify(row: { user_id: string; type: string; clan_id?: string | null; request_id?: string | null; actor_name?: string | null; clan_name?: string | null }) {
  const db = await admin();
  await db.from("notifications").insert(row);
}

async function createClanFor(userId: string, _name: string, region: string, _guildId: string) {
  const db = await admin();
  const { data: me } = await db.from("profiles").select("ff_uid, banned").eq("id", userId).single();
  if (!me?.ff_uid || me.banned) return { ok: false as const, error: "invalid" };
  const r = await lookupAccount(region, me.ff_uid);
  if (!r.data) return { ok: false as const, error: "unavailable" };
  const game = r.data.clan;
  if (!game || !canRegisterGameClan(me.ff_uid, game)) return { ok: false as const, error: "not_captain" };
  const { data: existing } = await db.from("clans").select("id, status").eq("guild_id", game.id).maybeSingle();
  if (existing) {
    await syncClan(existing.id);
    return { ok: true as const, clanId: existing.id };
  }
  const { data: c, error } = await db.from("clans").insert({
    name: game.name, region, guild_id: game.id, leader_id: userId, captain_id: game.captainId,
    captain_match: true, status: "approved", api_status: "verified", api_checked_at: new Date().toISOString(),
    level: game.level, member_num: game.memberNum, capacity: game.capacity,
  }).select("id").single();
  if (error || !c) return { ok: false as const, error: error?.code === "23505" ? "clan_exists" : "failed" };
  const { error: syncError } = await db.rpc("sync_verified_captain", { _clan: c.id, _captain: me.ff_uid });
  if (syncError) throw syncError;
  return { ok: true as const, clanId: c.id };
}

/** Creates the player account from Free Fire ID + in-game name. The device-held secret is the password. */
/** Public sign-up preview: shows the real Free Fire account so the player can confirm it is theirs. */
export const lookupForSignup = createServerFn({ method: "POST" })
  .validator((d: { uid: string; region: string }) => ({ uid: digits(d.uid), region: region(d.region) || "EU" }))
  .handler(async ({ data }) => {
    if (data.uid.length < 5) return { ok: false as const, error: "invalid" as const };
    const db = await admin();
    const [{ data: taken }, r] = await Promise.all([db.from("profiles").select("id").eq("ff_uid", data.uid).maybeSingle(), lookupAccount(data.region, data.uid)]);
    if (taken) return { ok: false as const, error: "uid_taken" as const };
    if (!r.data) return { ok: false as const, error: (r.status === "unavailable" ? "unavailable" : "not_found") as "unavailable" | "not_found" };
    const gid = r.data.guildId;
    const [{ data: appClan }, prof] = await Promise.all([
      gid ? db.from("clans").select("id, name").eq("guild_id", gid).eq("status", "approved").maybeSingle() : Promise.resolve({ data: null }),
      lookupProfile(data.region, data.uid).catch(() => null),
    ]);
    const br = prof?.br;
    const sum = (k: "kills" | "games" | "wins" | "headshots") =>
      br ? [br.solo, br.duo, br.squad].reduce<number | null>((a, m) => { const v = (m as any)[k === "kills" ? "eliminations" : k] ?? (m as any)[k]; return typeof v === "number" ? (a ?? 0) + v : a; }, null) : null;
    const extra = {
      likes: prof?.account?.likes ?? null,
      brPoints: prof?.account?.ranks.brPoints ?? null,
      csPoints: prof?.account?.ranks.csPoints ?? null,
      seasonId: prof?.account?.ranks.seasonId ?? null,
      kills: sum("kills"), games: sum("games"), wins: sum("wins"), headshots: sum("headshots"),
    };
    return {
      ...extra,
      ok: true as const,
      nickname: r.data.nickname,
      level: r.data.level,
      serverRegion: r.data.serverRegion,
      clan: r.data.clan ? { name: r.data.clan.name, guildId: r.data.clan.id, level: r.data.clan.level, memberNum: r.data.clan.memberNum, isCaptain: r.data.clan.captainId === data.uid } : null,
      appClan: appClan ? { id: appClan.id, name: appClan.name } : null,
    };
  });

export const registerPlayer = createServerFn({ method: "POST" })
  .validator((d: { uid: string; nickname: string; region: string; secret: string; avatarChoice: AvatarChoice; clanName?: string; guildId?: string; leader?: boolean; requestJoin?: boolean }) => ({
    avatarPath: defaultAvatarPath(d.avatarChoice),
    leader: !!d.leader,
    requestJoin: !!d.requestJoin,
    uid: digits(d.uid),
    nickname: clean(d.nickname, 30),
    region: region(d.region) || "EU",
    secret: clean(d.secret, 128),
    clanName: clean(d.clanName, 40),
    guildId: digits(d.guildId),
  }))
  .handler(async ({ data }) => {
    if (data.uid.length < 5 || data.secret.length < 6 || !data.avatarPath) return { ok: false as const, error: "invalid" };
    const db = await admin();
    const { data: taken } = await db.from("profiles").select("id").eq("ff_uid", data.uid).maybeSingle();
    if (taken) return { ok: false as const, error: "uid_taken" };
    const r = await lookupAccount(data.region, data.uid);
    if (!r.data) return { ok: false as const, error: "unavailable" };
    if (data.leader && !canRegisterGameClan(data.uid, r.data.clan)) return { ok: false as const, error: "not_captain" };
    const { data: created, error } = await db.auth.admin.createUser({ email: playerEmail(data.uid), password: data.secret, email_confirm: true });
    if (error || !created.user) { const weak = (error as { code?: string } | null)?.code === "weak_password" || /password/i.test(error?.message ?? ""); return { ok: false as const, error: (weak ? "weak_password" : "uid_taken") as "weak_password" | "uid_taken" }; }
    const id = created.user.id;
    await db
      .from("profiles")
      .update({
        ff_uid: data.uid,
        avatar_url: data.avatarPath,
        ff_region: data.region,
        ff_nickname: r.data?.nickname ?? (data.nickname || `Player ${data.uid}`),
        ff_level: r.data?.level ?? null,
        ff_guild_id: r.data?.guildId ?? null,
        ff_status: r.status,
        ff_checked_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (data.leader) {
      const c = await createClanFor(id, "", data.region, "");
      if (!c.ok) return { ok: false as const, error: c.error };
    }
    await saveGameAccount(id, data.uid, r.data);
    // Verified membership needs no invitation or approval.
    return { ok: true as const, email: playerEmail(data.uid) };
  });

export const createOwnClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { name: string; guildId?: string }) => ({ name: clean(d.name, 40), guildId: digits(d.guildId) }))
  .handler(async ({ data, context }) => {
    if (data.name.length < 2) return { ok: false as const, error: "invalid" };
    const db = await admin();
    const { data: me } = await db.from("profiles").select("ff_region, banned").eq("id", context.userId).single();
    if (me?.banned) return { ok: false as const, error: "banned" };
    const { data: led } = await db.from("clans").select("id").eq("leader_id", context.userId).eq("captain_match", true).in("status", ["approved", "pending"]).maybeSingle();
    if (led) return { ok: false as const, error: "clan_exists" };
    return createClanFor(context.userId, data.name, me?.ff_region ?? "EU", data.guildId);
  });

type GuildCheck = "ok" | "not_in_clan" | "unavailable";
// Re-reads the player's current Free Fire guild and compares it to the clan's Guild ID.
async function checkGuildMembership(userId: string, clanGuildId: string): Promise<GuildCheck> {
  if (!/^\d{4,}$/.test(clanGuildId)) return "unavailable";
  const db = await admin();
  const { data: me } = await db.from("profiles").select("ff_uid, ff_region").eq("id", userId).single();
  if (!me?.ff_uid) return "unavailable";
  const r = await lookupAccount(me.ff_region ?? "EU", me.ff_uid);
  if (!r.data) return "unavailable";
  await saveGameAccount(userId, me.ff_uid, r.data);
  return r.data.guildId === clanGuildId ? "ok" : "not_in_clan";
}

async function requireLeader(ctx: { supabase: any; userId: string }, clanId: string) {
  if (!(await canManage(ctx, clanId))) throw new Error("forbidden");
  const db = await admin();
  const { data: c } = await db.from("clans").select("id, name").eq("id", clanId).single();
  const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", ctx.userId).single();
  return { db, clanName: c?.name ?? null, myName: me?.ff_nickname ?? null };
}

export const findPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string; uid: string }) => ({ clanId: clean(d.clanId), uid: digits(d.uid) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireLeader(context, data.clanId);
    if (data.uid.length < 5) return { found: false as const, ff: null, player: null, inThisClan: false, inOtherClan: false };
    const { data: c } = await db.from("clans").select("region").eq("id", data.clanId).single();
    const [{ data: p }, ffr] = await Promise.all([
      db.from("profiles").select("id, ff_uid, ff_nickname, avatar_url").eq("ff_uid", data.uid).maybeSingle(),
      lookupAccount(c?.region ?? "EU", data.uid),
    ]);
    const ff = ffr.data
      ? { nickname: ffr.data.nickname, level: ffr.data.level, region: ffr.data.serverRegion, guildId: ffr.data.guildId, clanName: ffr.data.clan?.name ?? null }
      : null;
    if (!p) return { found: !!ff, ff, player: null, inThisClan: false, inOtherClan: false };
    const { data: m } = await db.from("clan_members").select("clan_id").eq("user_id", p.id).eq("status", "active").maybeSingle();
    return { found: true as const, ff, player: p, inThisClan: m?.clan_id === data.clanId, inOtherClan: !!m && m.clan_id !== data.clanId };
  });

export const inviteByUid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { clanId: string; userId: string }) => ({ clanId: clean(d.clanId), userId: clean(d.userId) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireLeader(context, data.clanId);
    if (data.userId === context.userId) return { ok: false as const, error: "invalid" };
    const { data: clan } = await db.from('clans').select('guild_id').eq('id', data.clanId).single();
    if (!clan) return { ok: false as const, error: 'invalid' };
    const verified = await checkGuildMembership(data.userId, clan.guild_id);
    return verified === 'ok' ? { ok: true as const } : { ok: false as const, error: verified };
  });

export const respondInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { requestId: string; accept: boolean }) => ({ requestId: clean(d.requestId), accept: !!d.accept }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: req } = await db.from("clan_join_requests").select("*").eq("id", data.requestId).eq("user_id", context.userId).maybeSingle();
    if (!req || req.status !== "pending") return { ok: false as const, error: "invalid" };
    const { data: c } = await db.from("clans").select("id, name, status, guild_id").eq("id", req.clan_id).single();
    const { data: me } = await db.from("profiles").select("ff_nickname, banned").eq("id", context.userId).single();
    if (data.accept) {
      if (!c || c.status !== "approved" || me?.banned) return { ok: false as const, error: "invalid" };
      const g = await checkGuildMembership(context.userId, c.guild_id);
      if (g === "not_in_clan" || g === "unavailable") return { ok: false as const, error: g };
      const { data: m } = await db.from("clan_members").select("clan_id").eq("user_id", context.userId).eq("status", "active").maybeSingle();
      if (m && m.clan_id !== c.id) return { ok: false as const, error: "already_in_clan" };
    }
    await db.from("clan_join_requests").update({ status: data.accept ? "accepted" : "rejected", responded_at: new Date().toISOString() }).eq("id", req.id);
    await db.from("notifications").update({ read: true }).eq("request_id", req.id).eq("user_id", context.userId);
    return { ok: true as const };
  });

export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { userId: string }) => ({ userId: clean(d.userId) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (data.userId === context.userId) throw new Error("forbidden");
    const db = await admin();
    const uid = data.userId;
    const { data: msgs } = await db.from("messages").select("id").eq("user_id", uid);
    const ids = (msgs ?? []).map((m) => m.id);
    if (ids.length) {
      await db.from("messages").update({ reply_to: null }).in("reply_to", ids);
      await db.from("message_reports").delete().in("message_id", ids);
      await db.from("messages").delete().in("id", ids);
    }
    await db.from("message_reports").delete().eq("reporter_id", uid);
    await db.from("clan_members").delete().eq("user_id", uid);
    await db.from("clan_join_requests").delete().or(`user_id.eq.${uid},invited_by.eq.${uid}`);
    await db.from("notifications").delete().eq("user_id", uid);
    await db.from("clans").update({ status: "suspended" }).eq("leader_id", uid);
    const { error } = await db.auth.admin.deleteUser(uid);
    if (error) return { ok: false as const };
    await audit(context.userId, "user_delete", uid, null);
    return { ok: true as const };
  });

// ---------- KW (clan wars) ----------
async function myLedClan(userId: string) {
  await refreshGameAccount(userId);
  const db = await admin();
  const { data } = await db.from("clans").select("id, name").eq("leader_id", userId).eq("captain_match", true).eq("status", "approved").maybeSingle();
  if (data) await syncClan(data.id);
  const { data: current } = await db.from("clans").select("id, name").eq("leader_id", userId).eq("status", "approved").eq("captain_match", true).maybeSingle();
  return { db, clan: current };
}
async function clanBusy(db: any, clanId: string) {
  const { data } = await db
    .from("clan_wars")
    .select("id")
    .or(`and(from_clan_id.eq.${clanId},status.in.(awaiting_leader,open,pending,active)),and(to_clan_id.eq.${clanId},status.eq.active)`)
    .limit(1);
  return !!data?.length;
}
async function clanLeaderId(db: any, clanId: string | null) {
  if (!clanId) return null;
  const { data } = await db.from("clans").select("leader_id, name").eq("id", clanId).eq("captain_match", true).single();
  return data as { leader_id: string; name: string | null } | null;
}

async function myKwClan(userId: string) {
  await refreshGameAccount(userId);
  const db = await admin();
  const { data: candidate } = await db.from("clans").select("id").eq("leader_id", userId).eq("status", "approved").maybeSingle();
  if (candidate) await syncClan(candidate.id);
  const { data: led } = await db.from("clans").select("id, name, leader_id").eq("leader_id", userId).eq("status", "approved").eq("captain_match", true).maybeSingle();
  if (led) return { db, clan: led, leader: true };
  const { data: m } = await db.from("clan_members").select("clan_id").eq("user_id", userId).eq("status", "active").maybeSingle();
  if (!m) return { db, clan: null, leader: false };
  const { data: c } = await db.from("clans").select("id, name, leader_id").eq("id", m.clan_id).eq("status", "approved").maybeSingle();
  return { db, clan: c, leader: false };
}


export type KwPlayer = { uid: string; nickname: string; level: number | null; region: string | null; clanName: string | null };
export const KW_MAX_SPECTATORS = 30;
/** Resolves the chosen KW players from real Free Fire data; never stores typed names. */
async function resolveRoster(db: any, userId: string, uids: string[], size: number) {
  const list = [...new Set(uids.map((u) => String(u).replace(/\D/g, "")).filter((u) => /^\d{5,15}$/.test(u)))];
  if (list.length !== size) return { ok: false as const, error: "roster" };
  const { data: me } = await db.from("profiles").select("ff_region").eq("id", userId).single();
  const res = await Promise.all(list.map((u) => lookupAccount(me?.ff_region ?? "EU", u)));
  if (res.some((r) => r.status !== "verified" || !r.data)) return { ok: false as const, error: "roster_ff" };
  const players: KwPlayer[] = res.map((r, i) => ({ uid: list[i]!, nickname: r.data!.nickname, level: r.data!.level, region: r.data!.serverRegion, clanName: r.data!.clan?.name ?? null }));
  return { ok: true as const, players };
}

export const createWar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { toClanId?: string | null; rules: string; format: string; players?: string[] }) => ({
    players: Array.isArray(d.players) ? d.players.slice(0, 6).map(String) : [],
    toClanId: d.toClanId ? clean(d.toClanId) : null,
    rules: clean(d.rules, 1500),
    format: ["1v1", "2v2", "4v4", "6v6"].includes(d.format) ? d.format : "4v4",
  }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myKwClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_member" };
    if (data.rules.length < 3) return { ok: false as const, error: "rules" };
    if (data.toClanId === clan.id) return { ok: false as const, error: "invalid" };
    if (await clanBusy(db, clan.id)) return { ok: false as const, error: "busy" };
    let target: Awaited<ReturnType<typeof clanLeaderId>> = null;
    if (data.toClanId) {
      target = await clanLeaderId(db, data.toClanId);
      if (!target) return { ok: false as const, error: "invalid" };
    }
    const ro = await resolveRoster(db, context.userId, data.players, Number(data.format.split("v")[0]));
    if (!ro.ok) return ro;
    const status = newWarStatus(!!data.toClanId);
    const { data: w, error } = await db
      .from("clan_wars")
      .insert({ from_clan_id: clan.id, to_clan_id: data.toClanId, rules: data.rules, format: data.format, status, requested_by: context.userId, roster: ro.players })
      .select("id")
      .single();
    if (error || !w) return { ok: false as const, error: "failed" };
    const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", context.userId).single();
    if (target) await db.from("notifications").insert({ user_id: target.leader_id, type: "kw_challenge", war_id: w.id, clan_id: clan.id, actor_name: me?.ff_nickname ?? null, clan_name: clan.name });
    return { ok: true as const, id: w.id, awaiting: false };
  });

/** Leader approves or rejects a KW request made by one of their members. */
export const approveWarRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; accept: boolean }) => ({ warId: clean(d.warId), accept: !!d.accept }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader" };
    const { data: w } = await db.from("clan_wars").select("*").eq("id", data.warId).single();
    if (!w || w.from_clan_id !== clan.id || w.status !== "awaiting_leader") return { ok: false as const, error: "taken" };
    const now = new Date().toISOString();
    const status = data.accept ? (w.to_clan_id ? "pending" : "open") : "rejected";
    const { data: done } = await db.from("clan_wars").update({ status, ...(data.accept ? {} : { closed_at: now }) }).eq("id", w.id).eq("status", "awaiting_leader").select("id");
    if (!done?.length) return { ok: false as const, error: "taken" };
    await db.from("notifications").update({ read: true }).eq("war_id", w.id).eq("user_id", context.userId);
    const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", context.userId).single();
    if (w.requested_by) await db.from("notifications").insert({ user_id: w.requested_by, type: data.accept ? "kw_req_approved" : "kw_req_denied", war_id: w.id, clan_id: clan.id, actor_name: me?.ff_nickname ?? null, clan_name: clan.name });
    if (data.accept && w.to_clan_id) {
      const target = await clanLeaderId(db, w.to_clan_id);
      if (target) await db.from("notifications").insert({ user_id: target.leader_id, type: "kw_challenge", war_id: w.id, clan_id: clan.id, actor_name: me?.ff_nickname ?? null, clan_name: clan.name });
    }
    return { ok: true as const };
  });

export const respondWar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; accept: boolean; players?: string[] }) => ({ warId: clean(d.warId), accept: !!d.accept, players: Array.isArray(d.players) ? d.players.slice(0, 6).map(String) : [] }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader" };
    const { data: w } = await db.from("clan_wars").select("*").eq("id", data.warId).single();
    if (!w || w.from_clan_id === clan.id) return { ok: false as const, error: "invalid" };
    if (w.status === "pending" && w.to_clan_id !== clan.id) return { ok: false as const, error: "invalid" };
    if (w.status !== "pending" && w.status !== "open") return { ok: false as const, error: "taken" };
    if (data.accept && (await clanBusy(db, clan.id))) return { ok: false as const, error: "busy" };
    let toRoster: KwPlayer[] = [];
    if (data.accept) {
      const ro = await resolveRoster(db, context.userId, data.players, Number(String(w.format).split("v")[0]) || 4);
      if (!ro.ok) return ro;
      toRoster = ro.players;
    }
    const now = new Date().toISOString();
    const upd = data.accept
      ? { status: "active", to_clan_id: clan.id, accepted_at: now, to_roster: toRoster }
      : { status: "rejected", closed_at: now };
    const { data: done } = await db.from("clan_wars").update(upd).eq("id", w.id).eq("status", w.status).select("id");
    if (!done?.length) return { ok: false as const, error: "taken" };
    await db.from("notifications").update({ read: true }).eq("war_id", w.id).eq("user_id", context.userId);
    const from = await clanLeaderId(db, w.from_clan_id);
    const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", context.userId).single();
    if (from) await db.from("notifications").insert({ user_id: from.leader_id, type: data.accept ? "kw_accepted" : "kw_rejected", war_id: w.id, clan_id: clan.id, actor_name: me?.ff_nickname ?? null, clan_name: clan.name });
    return { ok: true as const, id: w.id };
  });

export const closeWar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string }) => ({ warId: clean(d.warId) }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader" };
    const { data: w } = await db.from("clan_wars").select("*").eq("id", data.warId).single();
    if (!w) return { ok: false as const, error: "invalid" };
    const now = new Date().toISOString();
    const side = w.from_clan_id === clan.id ? "from" : w.to_clan_id === clan.id ? "to" : null;
    if (!side) return { ok: false as const, error: "invalid" };
    if (w.status === "open" || w.status === "pending") {
      if (side !== "from") return { ok: false as const, error: "invalid" };
      await db.from("clan_wars").update({ status: "cancelled", closed_at: now }).eq("id", w.id);
      return { ok: true as const };
    }
    if (w.status !== "active") return { ok: false as const, error: "invalid" };
    const fromClosed = side === "from" ? true : w.from_closed;
    const toClosed = side === "to" ? true : w.to_closed;
    const both = fromClosed && toClosed;
    await db.from("clan_wars").update({ from_closed: fromClosed, to_closed: toClosed, ...(both ? { status: "closed", closed_at: now } : {}) }).eq("id", w.id);
    const other = await clanLeaderId(db, side === "from" ? w.to_clan_id : w.from_clan_id);
    const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", context.userId).single();
    if (other) await db.from("notifications").insert({ user_id: other.leader_id, type: "kw_closed", war_id: w.id, clan_id: clan.id, actor_name: me?.ff_nickname ?? null, clan_name: clan.name });
    return { ok: true as const };
  });

/** KW room: a leader confirms their team entered the game and is ready. */
export const setKwReady = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string }) => ({ warId: clean(d.warId) }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader" };
    const { data: w } = await db.from("clan_wars").select("*").eq("id", data.warId).single();
    if (!w || w.status !== "active") return { ok: false as const, error: "invalid" };
    const side = w.from_clan_id === clan.id ? "from" : w.to_clan_id === clan.id ? "to" : null;
    if (!side) return { ok: false as const, error: "invalid" };
    await db.from("clan_wars").update(side === "from" ? { from_ready: true } : { to_ready: true }).eq("id", w.id);
    return { ok: true as const };
  });

/** KW room: after both sides were ready, each leader reports win or loss. */
export const reportKwResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; result: string }) => ({ warId: clean(d.warId), result: d.result === "win" ? "win" : "loss" }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader" };
    const { data: w } = await db.from("clan_wars").select("*").eq("id", data.warId).single();
    if (!w || w.status !== "active" || !w.from_ready || !w.to_ready) return { ok: false as const, error: "invalid" };
    const side = w.from_clan_id === clan.id ? "from" : w.to_clan_id === clan.id ? "to" : null;
    if (!side) return { ok: false as const, error: "invalid" };
    await db.from("clan_wars").update(side === "from" ? { from_result: data.result } : { to_result: data.result }).eq("id", w.id);
    return { ok: true as const };
  });

export const sendKwMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; body: string }) => ({ warId: clean(d.warId), body: clean(d.body, 1000) }))
  .handler(async ({ data, context }) => {
    if (!data.body) return { ok: false as const };
    const { db, clan } = await myKwClan(context.userId);
    if (!clan) return { ok: false as const };
    const { data: w } = await db.from("clan_wars").select("from_clan_id, to_clan_id, status").eq("id", data.warId).single();
    if (!w || w.status !== "active" || (w.from_clan_id !== clan.id && w.to_clan_id !== clan.id)) return { ok: false as const };
    const { data: allowed } = await context.supabase.rpc("can_enter_kw", { _war: data.warId, _user: context.userId });
    if (!allowed) return { ok: false as const };
    const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", context.userId).single();
    await db.from("kw_messages").insert({ war_id: data.warId, user_id: context.userId, author_name: me?.ff_nickname ?? null, clan_id: clan.id, body: data.body });
    return { ok: true as const };
  });

// ---------- KW room: invitations, spectators and seats ----------
async function kwSide(db: any, warId: string, clanId: string) {
  const { data: w } = await db.from("clan_wars").select("*").eq("id", warId).single();
  if (!w || !["active", "open", "pending", "awaiting_leader"].includes(w.status)) return null;
  const side = w.from_clan_id === clanId ? "from" : w.to_clan_id === clanId ? "to" : null;
  return side ? { w, side: side as "from" | "to" } : null;
}

/** Leader: clanmates that can be invited into the KW room, with their invitation state. */
export const kwRoomCandidates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string }) => ({ warId: clean(d.warId) }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader", players: [] };
    const ws = await kwSide(db, data.warId, clan.id);
    if (!ws) return { ok: false as const, error: "invalid", players: [] };
    const roster: KwPlayer[] = (ws.side === "from" ? ws.w.roster : ws.w.to_roster) ?? [];
    const { data: ms } = await db.from("clan_members").select("user_id").eq("clan_id", clan.id).eq("status", "active");
    const ids = (ms ?? []).map((m: any) => m.user_id).filter((u: string) => u !== context.userId);
    if (!ids.length) return { ok: true as const, players: [] };
    const [{ data: ps }, { data: parts }] = await Promise.all([
      db.from("profiles").select("id, ff_uid, ff_nickname, ff_level, avatar_url").in("id", ids).eq("banned", false),
      db.from("kw_participants").select("user_id, role, status").eq("war_id", data.warId).in("user_id", ids),
    ]);
    const pm = new Map((parts ?? []).map((p: any) => [p.user_id, p]));
    const players = (ps ?? [])
      .filter((p: any) => p.ff_uid)
      .map((p: any) => ({
        userId: p.id as string, uid: p.ff_uid as string, nickname: p.ff_nickname as string | null, level: p.ff_level as number | null, avatar: p.avatar_url as string | null,
        inRoster: roster.some((r) => r?.uid === p.ff_uid),
        status: (pm.get(p.id)?.status ?? null) as string | null, role: (pm.get(p.id)?.role ?? null) as string | null,
      }));
    return { ok: true as const, players };
  });

/** Leader invites an active clanmate into the room as player or spectator. */
export const inviteToKwRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; userId: string; role: string }) => ({ warId: clean(d.warId), userId: clean(d.userId), role: d.role === "player" ? "player" : "spectator" }))
  .handler(async ({ data, context }) => {
    const { db, clan } = await myLedClan(context.userId);
    if (!clan) return { ok: false as const, error: "not_leader" };
    const ws = await kwSide(db, data.warId, clan.id);
    if (!ws) return { ok: false as const, error: "invalid" };
    const { data: m } = await db.from("clan_members").select("user_id").eq("clan_id", clan.id).eq("user_id", data.userId).eq("status", "active").maybeSingle();
    if (!m || data.userId === context.userId) return { ok: false as const, error: "invalid" };
    const { count } = await db.from("kw_participants").select("user_id", { count: "exact", head: true }).eq("war_id", data.warId).eq("role", "spectator").eq("status", "accepted");
    if (data.role === "spectator" && (count ?? 0) >= KW_MAX_SPECTATORS) return { ok: false as const, error: "full" };
    const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", context.userId).single();
    const { error } = await db.from("kw_participants").upsert({ war_id: data.warId, user_id: data.userId, clan_id: clan.id, role: data.role, status: "invited", invited_by: context.userId, nickname: me?.ff_nickname ?? null, created_at: new Date().toISOString() });
    if (error) return { ok: false as const, error: "failed" };
    return { ok: true as const };
  });

/** Invited player accepts or declines entering the KW room. */
export const respondKwRoomInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; accept: boolean }) => ({ warId: clean(d.warId), accept: !!d.accept }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: p } = await db.from("kw_participants").select("*").eq("war_id", data.warId).eq("user_id", context.userId).eq("status", "invited").maybeSingle();
    if (!p) return { ok: false as const, error: "invalid" };
    if (!data.accept) {
      await db.from("kw_participants").update({ status: "declined" }).eq("war_id", data.warId).eq("user_id", context.userId);
      return { ok: true as const };
    }
    const ws = await kwSide(db, data.warId, p.clan_id);
    if (!ws) return { ok: false as const, error: "invalid" };
    await db.from("kw_participants").update({ status: "accepted", role: "spectator" }).eq("war_id", data.warId).eq("user_id", context.userId);
    if (p.role === "player") await seat(db, ws, context.userId, p.clan_id, "player");
    return { ok: true as const };
  });

async function seat(db: any, ws: { w: any; side: "from" | "to" }, userId: string, clanId: string, to: "player" | "spectator") {
  const key = ws.side === "from" ? "roster" : "to_roster";
  if (ws.side === "to" && ws.w.status !== "active") return { ok: false as const, error: "invalid" };
  const { data: prof } = await db.from("profiles").select("ff_uid, ff_nickname, ff_level, ff_region").eq("id", userId).single();
  if (!prof?.ff_uid) return { ok: false as const, error: "invalid" };
  const roster: KwPlayer[] = (ws.w[key] ?? []).filter((r: any) => r && typeof r.uid === "string");
  const size = Number(String(ws.w.format).split("v")[0]) || 4;
  const without = roster.filter((r) => r.uid !== prof.ff_uid);
  if (to === "player") {
    if (without.length !== roster.length) return { ok: true as const };
    if (roster.length >= size) return { ok: false as const, error: "full" };
    const { data: c } = await db.from("clans").select("name").eq("id", clanId).single();
    const next = [...roster, { uid: prof.ff_uid, nickname: prof.ff_nickname ?? prof.ff_uid, level: prof.ff_level, region: prof.ff_region, clanName: c?.name ?? null }];
    const { data: done } = await db.from("clan_wars").update({ [key]: next }).eq("id", ws.w.id).eq(key, JSON.stringify(roster)).select("id");
    if (!done?.length) return { ok: false as const, error: "taken" };
    await db.from("kw_participants").update({ role: "player" }).eq("war_id", ws.w.id).eq("user_id", userId);
    return { ok: true as const };
  }
  const { count } = await db.from("kw_participants").select("user_id", { count: "exact", head: true }).eq("war_id", ws.w.id).eq("role", "spectator").eq("status", "accepted").neq("user_id", userId);
  if ((count ?? 0) >= KW_MAX_SPECTATORS) return { ok: false as const, error: "full" };
  if (without.length !== roster.length) await db.from("clan_wars").update({ [key]: without }).eq("id", ws.w.id);
  const { data: me } = await db.from("profiles").select("ff_nickname").eq("id", userId).single();
  await db.from("kw_participants").upsert({ war_id: ws.w.id, user_id: userId, clan_id: clanId, role: "spectator", status: "accepted", invited_by: userId, nickname: me?.ff_nickname ?? null });
  return { ok: true as const };
}

/** Room member taps a free team slot or the spectator list to move there. */
export const moveKwSeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { warId: string; to: string }) => ({ warId: clean(d.warId), to: d.to === "player" ? ("player" as const) : ("spectator" as const) }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("can_enter_kw", { _war: data.warId, _user: context.userId });
    if (!allowed) return { ok: false as const, error: "forbidden" };
    const { db, clan } = await myKwClan(context.userId);
    if (!clan) return { ok: false as const, error: "invalid" };
    const ws = await kwSide(db, data.warId, clan.id);
    if (!ws || (ws.w.from_ready && ws.w.to_ready)) return { ok: false as const, error: "invalid" };
    return seat(db, ws, context.userId, clan.id, data.to);
  });

// ---------- Password reset (pre-linked Telegram proof required) ----------
async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}
const RESET_TTL_MS = 24 * 3600_000;

/** Legacy public entry: administrator approval alone cannot prove account ownership. */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((d: { uid: string }) => ({ uid: clean(d.uid, 20).replace(/\D/g, "") }))
  .handler(async ({ data }) => {
    // A public ID and a request secret prove only who opened a request, not account ownership.
    return { ok: false as const, error: "identity_required" as const };
  });

/** Legacy polling never returns administrator-issued recovery codes. */
export const checkPasswordReset = createServerFn({ method: "POST" })
  .validator((d: { requestId: string; secret: string }) => ({ requestId: clean(d.requestId, 40), secret: clean(d.secret, 80) }))
  .handler(async ({ data }) => {
    // Never expose legacy administrator-approved recovery codes to the requesting browser.
    return { status: "expired" as const, code: null as string | null };
  });

export const completePasswordReset = createServerFn({ method: "POST" })
  .validator((d: { requestId: string; secret: string; code: string; password: string }) => ({
    requestId: clean(d.requestId, 40),
    secret: clean(d.secret, 80),
    code: clean(d.code, 10),
    password: String(d.password ?? "").slice(0, 72),
  }))
  .handler(async ({ data }) => {
    if (data.password.length < 6) return { ok: false as const, error: "weak_password" as const };
    if (!/^[0-9a-f-]{36}$/i.test(data.requestId) || !/^\d{6}$/.test(data.code)) return { ok: false as const, error: 'bad_code' as const };
    if (!(await allowAction(`reset-code:${data.requestId}`, 8, 600)) || !(await allowAction(`reset-code-ip:${callerKey()}`, 20, 600))) return { ok: false as const, error: 'bad_code' as const };
    const db = await admin();
    const consumed = await db.rpc('consume_password_reset', { _id: data.requestId, _secret: await sha256(data.secret), _code: data.code, _hash: await sha256(data.code) });
    if (consumed.error) throw new Error('Recovery unavailable');
    const r = consumed.data as { userId?: string; uid?: string; error?: string };
    if (!r.userId || !r.uid) return { ok: false as const, error: r.error === 'bad_code' ? 'bad_code' as const : 'expired' as const };
    const { error } = await db.auth.admin.updateUserById(r.userId, { password: data.password });
    if (error) return { ok: false as const, error: "weak_password" as const };
    return { ok: true as const, uid: r.uid };
  });

export const adminListResets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const db = await admin();
    const since = new Date(Date.now() - RESET_TTL_MS).toISOString();
    const { data } = await db
      .from("password_reset_requests")
      .select("id, ff_uid, nickname, status, created_at, mode, expires_at")
      .in("status", ["pending", "approved"])
      .gte("created_at", since)
      .order("created_at", { ascending: false });
    return data ?? [];
  });

/** Superadmin-only: replaces a player's password with a random temporary one, shown once to the administrator. */
export const adminTempPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { uid: string }) => ({ uid: digits(d.uid) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (data.uid.length < 5) return { ok: false as const, error: 'not_found' as const };
    if (!(await allowAction(`temp-password:${context.userId}`, 10, 3600))) return { ok: false as const, error: 'too_many' as const };
    const db = await admin();
    const { data: rows } = await db.from('profiles').select('id, ff_nickname').eq('ff_uid', data.uid).limit(2);
    const target = rows?.length === 1 ? rows[0] : null;
    if (!target) return { ok: false as const, error: 'not_found' as const };
    const { data: roles } = await db.from('user_roles').select('role').eq('user_id', target.id).eq('role', 'superadmin').limit(1);
    if (roles?.length) return { ok: false as const, error: 'protected' as const };
    const current = await db.auth.admin.getUserById(target.id);
    if (current.error || !current.data.user) return { ok: false as const, error: 'not_found' as const };
    const { temporaryPassword } = await import('./password-recovery');
    const password = temporaryPassword(crypto.getRandomValues(new Uint8Array(8)));
    const { error } = await db.auth.admin.updateUserById(target.id, { password, app_metadata: { ...current.data.user.app_metadata, temp_password: true } });
    if (error) return { ok: false as const, error: 'failed' as const };
    await audit(context.userId, 'temp_password', data.uid, null);
    return { ok: true as const, password, nickname: target.ff_nickname as string | null, uid: data.uid };
  });

/** Called by the player after choosing an own password; only clears the caller's temporary-password mark. */
export const finishTempPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const current = await db.auth.admin.getUserById(context.userId);
    if (current.error || !current.data.user) throw new Error('Account unavailable');
    if (current.data.user.app_metadata?.['temp_password'] !== true) return { ok: true as const };
    const { error } = await db.auth.admin.updateUserById(context.userId, { app_metadata: { ...current.data.user.app_metadata, temp_password: false } });
    if (error) throw new Error('Account unavailable');
    return { ok: true as const };
  });

export const adminDecideReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: string; approve: boolean }) => ({ id: clean(d.id, 40), approve: !!d.approve }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    if (data.approve) return { ok: false as const, error: 'identity_required' as const };
    await db.from('password_reset_requests').update({ status: 'rejected' }).eq('id', data.id).eq('mode', 'admin').eq('status', 'pending');
    await audit(context.userId, 'reset_reject', data.id, null);
    return { ok: true as const };
  });
