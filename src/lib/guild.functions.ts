import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const clanProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { guildId: string }) => ({ guildId: String(d.guildId ?? "").replace(/\D/g, "").slice(0, 20) }))
  .handler(async ({ data, context }) => {
    const { data: clan, error } = await context.supabase.from("clans").select("id, guild_id, name, level, member_num, capacity, region, captain_id, logo_url, slogan, points, points_status").eq("guild_id", data.guildId).eq("status", "approved").maybeSingle();
    if (error) throw error;
    if (!clan) return null;
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: captain } = clan.captain_id ? await db.from("profiles").select("ff_uid, ff_nickname, avatar_url, ff_region").eq("ff_uid", clan.captain_id).eq("banned", false).maybeSingle() : { data: null };
    return { ...clan, captain };
  });

export const myGameClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: me } = await context.supabase.from("profiles").select("ff_uid, ff_region, banned").eq("id", context.userId).single();
    if (!me?.ff_uid || me.banned) return { status: "unavailable" as const, clan: null, guildId: null };
    const { lookupAccount } = await import("./ff.server");
    const r = await lookupAccount(me.ff_region ?? "EU", me.ff_uid);
    return { status: r.status, clan: r.data?.clan ?? null, guildId: r.data?.guildId ?? null };
  });

export const requestMyGameClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { guildId: string }) => ({ guildId: String(d.guildId ?? "").replace(/\D/g, "").slice(0, 20) }))
  .handler(async ({ data, context }) => {
    const { data: me } = await context.supabase.from("profiles").select("ff_uid, ff_region, banned").eq("id", context.userId).single();
    if (!me?.ff_uid || me.banned) return { ok: false as const, error: "invalid" };
    const { lookupAccount } = await import("./ff.server");
    const r = await lookupAccount(me.ff_region ?? "EU", me.ff_uid);
    if (!r.data) return { ok: false as const, error: "unavailable" };
    if (!r.data.clan || r.data.clan.id !== data.guildId) return { ok: false as const, error: "clan_changed" };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: active } = await db.from("clan_members").select("clan_id").eq("user_id", context.userId).eq("status", "active").maybeSingle();
    if (active) return { ok: false as const, error: "already_in_clan" };
    await db.from("profiles").update({ ff_guild_id: data.guildId, ff_nickname: r.data.nickname, ff_status: "verified", ff_checked_at: new Date().toISOString() }).eq("id", context.userId);
    const { data: old } = await db.from("guild_join_intents").select("status").eq("user_id", context.userId).eq("guild_id", data.guildId).maybeSingle();
    if (old?.status === "delivered") return { ok: true as const, waitingLeader: false };
    const { error } = await db.from("guild_join_intents").upsert({ user_id: context.userId, guild_id: data.guildId, region: me.ff_region ?? "EU", clan_name: r.data.clan.name, status: "pending" }, { onConflict: "user_id,guild_id" });
    if (error) throw error;
    const { data: c } = await db.from("clans").select("id, leader_id").eq("guild_id", data.guildId).eq("status", "approved").maybeSingle();
    if (c) {
      const { error: syncError } = await db.rpc("sync_verified_captain", { _clan: c.id, _captain: r.data.clan.captainId ?? "" });
      if (syncError) throw syncError;
      const { data: delivered } = await db.from("guild_join_intents").select("status").eq("user_id", context.userId).eq("guild_id", data.guildId).single();
      return { ok: true as const, waitingLeader: delivered?.status !== "delivered" };
    }
    return { ok: true as const, waitingLeader: true };
  });