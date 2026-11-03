import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lookupAccount, lookupGuild } from "./ff.server";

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
  .inputValidator((d: { region: string; uid: string }) => ({ region: region(d.region), uid: digits(d.uid) }))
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
  .inputValidator((d: { region: string; guildId: string }) => ({ region: region(d.region), guildId: digits(d.guildId) }))
  .handler(async ({ data }) => {
    if (!data.region || data.guildId.length < 4) return { status: "unavailable" as const, data: null };
    return lookupGuild(data.region, data.guildId);
  });

export const applyClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { region: string; guildId: string; note?: string }) => ({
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
    const g = await lookupGuild(data.region, data.guildId);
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
  const db = await admin();
  const { data: c } = await db.from("clans").select("leader_id, status").eq("id", clanId).single();
  if (c?.leader_id === ctx.userId && c.status === "approved") return true;
  const { data: isAdmin } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "superadmin" });
  return !!isAdmin;
}

export const createInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clanId: string; days: number }) => ({ clanId: clean(d.clanId, 40), days: Math.min(30, Math.max(1, Number(d.days) || 7)) }))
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
  .inputValidator((d: { id: string; clanId: string }) => ({ id: clean(d.id), clanId: clean(d.clanId) }))
  .handler(async ({ data, context }) => {
    if (!(await canManage(context, data.clanId))) throw new Error("forbidden");
    const db = await admin();
    await db.from("clan_invites").update({ revoked: true }).eq("id", data.id).eq("clan_id", data.clanId);
    return { ok: true };
  });

export const inviteInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { token: string }) => ({ token: clean(d.token, 64) }))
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
  .inputValidator((d: { token: string }) => ({ token: clean(d.token, 64) }))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: inv } = await db.from("clan_invites").select("clan_id, expires_at, revoked").eq("token", data.token).maybeSingle();
    if (!inv || inv.revoked || new Date(inv.expires_at) < new Date()) return { ok: false as const, error: "invite_invalid" };
    const { data: me } = await db.from("profiles").select("ff_uid, ff_guild_id, ff_status, banned").eq("id", context.userId).single();
    if (!me?.ff_uid) return { ok: false as const, error: "link_uid_first" };
    if (me.banned) return { ok: false as const, error: "banned" };
    const { data: c } = await db.from("clans").select("id, guild_id, status, require_leader_approval").eq("id", inv.clan_id).single();
    if (!c || c.status !== "approved") return { ok: false as const, error: "invite_invalid" };
    const { data: active } = await db.from("clan_members").select("clan_id").eq("user_id", context.userId).eq("status", "active").maybeSingle();
    if (active && active.clan_id !== c.id) return { ok: false as const, error: "already_in_clan" };
    if (active) return { ok: true as const, status: "active" as const };
    // Auto-access only when the game data confirms membership and the leader allows it.
    const verified = me.ff_status === "verified" && me.ff_guild_id === c.guild_id;
    const status = verified && !c.require_leader_approval ? "active" : "pending";
    await db.from("clan_members").upsert({ clan_id: c.id, user_id: context.userId, status, role: "member" });
    return { ok: true as const, status };
  });

export const setMemberStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clanId: string; userId: string; status: "active" | "removed" }) => ({
    clanId: clean(d.clanId),
    userId: clean(d.userId),
    status: d.status === "active" ? ("active" as const) : ("removed" as const),
  }))
  .handler(async ({ data, context }) => {
    if (!(await canManage(context, data.clanId))) throw new Error("forbidden");
    const db = await admin();
    const { data: c } = await db.from("clans").select("leader_id").eq("id", data.clanId).single();
    if (c?.leader_id === data.userId) throw new Error("forbidden");
    if (data.status === "active") {
      const { data: other } = await db.from("clan_members").select("clan_id").eq("user_id", data.userId).eq("status", "active").maybeSingle();
      if (other && other.clan_id !== data.clanId) return { ok: false as const, error: "already_in_clan" };
    }
    await db.from("clan_members").update({ status: data.status }).eq("clan_id", data.clanId).eq("user_id", data.userId);
    return { ok: true as const };
  });

export const leaveClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data: led } = await db.from("clans").select("id").eq("leader_id", context.userId).eq("status", "approved").maybeSingle();
    if (led) return { ok: false as const, error: "leader_cannot_leave" };
    await db.from("clan_members").update({ status: "removed" }).eq("user_id", context.userId).in("status", ["active", "pending"]);
    return { ok: true as const };
  });

// ---------- Admin ----------

export const adminSetClanStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clanId: string; status: "approved" | "rejected" | "suspended" | "pending" }) => ({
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
    if (data.status === "approved") {
      const { data: other } = await db.from("clan_members").select("clan_id").eq("user_id", c.leader_id).eq("status", "active").maybeSingle();
      if (other && other.clan_id !== c.id) {
        await db.from("clan_members").update({ status: "removed" }).eq("user_id", c.leader_id).eq("clan_id", other.clan_id);
      }
      await db.from("clan_members").upsert({ clan_id: c.id, user_id: c.leader_id, role: "leader", status: "active" });
    }
    await db.from("clans").update({ status: data.status }).eq("id", c.id);
    await audit(context.userId, "clan_status", c.id, { status: data.status });
    return { ok: true };
  });

export const adminSyncClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clanId: string }) => ({ clanId: clean(d.clanId) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: c } = await db.from("clans").select("id, region, guild_id, leader_id").eq("id", data.clanId).single();
    if (!c) throw new Error("not_found");
    const g = await lookupGuild(c.region, c.guild_id);
    const now = new Date().toISOString();
    if (g.data) {
      const { data: leader } = await db.from("profiles").select("ff_uid").eq("id", c.leader_id).single();
      await db
        .from("clans")
        .update({
          name: g.data.name,
          level: g.data.level,
          member_num: g.data.memberNum,
          capacity: g.data.capacity,
          captain_id: g.data.captainId,
          captain_match: g.data.captainId ? g.data.captainId === leader?.ff_uid : null,
          api_status: "verified",
          api_checked_at: now,
        })
        .eq("id", c.id);
    } else {
      await db.from("clans").update({ api_status: "unavailable", api_checked_at: now }).eq("id", c.id);
    }
    await audit(context.userId, "clan_sync", c.id, { status: g.status });
    return { status: g.status };
  });

export const adminSaveRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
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
  .inputValidator((d: { roundId: string; clanId: string }) => ({ roundId: clean(d.roundId), clanId: clean(d.clanId) }))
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
  .inputValidator((d: { id: string; status: "pending" | "confirmed" | "delivered" }) => ({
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

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { rules_ro: string; rules_ru: string; announcement_ro: string; announcement_ru: string }) => ({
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
  .inputValidator((d: { path: string | null; width?: number; height?: number }) => ({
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
  .inputValidator((d: { userId: string; banned: boolean }) => ({ userId: clean(d.userId), banned: !!d.banned }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (data.userId === context.userId) throw new Error("forbidden");
    const db = await admin();
    await db.from("profiles").update({ banned: data.banned }).eq("id", data.userId);
    await audit(context.userId, data.banned ? "user_ban" : "user_unban", data.userId, null);
    return { ok: true };
  });
