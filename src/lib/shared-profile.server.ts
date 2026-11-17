import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { lookupAccount } from "./ff.server";
import { defaultAvatarUrl } from "./default-avatars";

/** Only the explicitly public identity projection is readable by anonymous visitors. */
export async function readSharedProfile(uid: string) {
  if (!/^\d{5,15}$/.test(uid)) return null;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("profile_unavailable");
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const h = new Headers(init?.headers);
      if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
      h.set("apikey", key);
      return fetch(input, { ...init, headers: h });
    } },
  });
  const { data, error } = await db.rpc("shared_player_profile", { _uid: uid });
  if (error) throw new Error("profile_unavailable");
  const p = data?.[0];
  if (!p) return null;
  const game = await lookupAccount(p.region ?? "CIS", uid);
  const rawLikes: unknown = game.data?.rawBasic?.liked;
  const parsedLikes = typeof rawLikes === "number" || typeof rawLikes === "string" ? Number(rawLikes) : NaN;
  let avatarUrl = defaultAvatarUrl(p.avatar);
  if (!avatarUrl && p.avatar && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|gif|png|jpe?g)$/i.test(p.avatar)) {
    // The public projection already proved this is the selected photo of a visible player.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const signed = await supabaseAdmin.storage.from("avatars").createSignedUrl(p.avatar, 3600);
    avatarUrl = signed.data?.signedUrl ?? null;
  }
  return {
    uid: p.uid, nickname: game.data?.nickname ?? p.nickname,
    level: game.data?.level ?? p.level, region: game.data?.serverRegion ?? p.region,
    avatar: p.avatar, avatarUrl, banner: p.banner,
    clanName: game.data?.clan?.name ?? null,
    guildId: game.data?.guildId ?? null,
    clanVerified: game.status === "verified",
    likes: Number.isFinite(parsedLikes) && parsedLikes >= 0 ? parsedLikes : null,
  };
}