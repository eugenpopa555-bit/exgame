import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { refreshGameAccount, syncGameClan } from './clan-sync.server';
import { lookupAccount } from './ff.server';

export const clanProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { guildId: string }) => ({ guildId: String(d.guildId ?? "").replace(/\D/g, "").slice(0, 20) }))
  .handler(async ({ data, context }) => {
    const { data: visible } = await context.supabase.from('clans').select('id').eq('guild_id', data.guildId).eq('status', 'approved').maybeSingle();
    if (!visible) return null;
    await syncGameClan(visible.id);
    const { data: clan, error } = await context.supabase.from("clans").select("id, guild_id, name, level, member_num, capacity, region, captain_id, logo_url, slogan, points, points_status, api_status, api_checked_at").eq("id", visible.id).maybeSingle();
    if (error) throw error;
    if (!clan) return null;
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: registered } = clan.captain_id ? await db.from("profiles").select("ff_uid, ff_nickname, avatar_url, ff_region").eq("ff_uid", clan.captain_id).eq("banned", false).maybeSingle() : { data: null };
    const live = !registered && clan.captain_id ? await lookupAccount(clan.region, clan.captain_id) : null;
    const captain = clan.captain_id ? {
      ff_uid: clan.captain_id, ff_nickname: registered?.ff_nickname ?? live?.data?.nickname ?? null,
      avatar_url: registered?.avatar_url ?? null, ff_region: registered?.ff_region ?? live?.data?.serverRegion ?? clan.region,
      registered: !!registered,
      verified: clan.api_status === 'verified',
    } : null;
    return { ...clan, captain };
  });

export const myGameClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await refreshGameAccount(context.userId);
    const { data: me } = await context.supabase.from("profiles").select("ff_uid, ff_region, ff_guild_id, ff_clan_data, ff_status, banned").eq("id", context.userId).single();
    if (!me?.ff_uid || me.banned) return { status: "unavailable" as const, clan: null, guildId: null };
    return { status: me.ff_status === 'verified' ? 'verified' as const : 'unavailable' as const,
      clan: me.ff_clan_data as { id: string; name: string; level: number | null; memberNum: number | null; capacity: number | null; captainId: string | null } | null,
      guildId: me.ff_guild_id };
  });

export const requestMyGameClan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { guildId: string }) => ({ guildId: String(d.guildId ?? "").replace(/\D/g, "").slice(0, 20) }))
  .handler(async ({ data, context }) => {
    // Backward-compatible endpoint: no new requests, only real-game reconciliation.
    await refreshGameAccount(context.userId, true);
    const { data: me } = await context.supabase.from('profiles').select('ff_guild_id, ff_status, banned').eq('id', context.userId).single();
    if (!me || me.banned || me.ff_status !== 'verified') return { ok: false as const, error: 'unavailable' };
    if (me.ff_guild_id !== data.guildId) return { ok: false as const, error: 'clan_changed' };
    return { ok: true as const, waitingLeader: false };
  });