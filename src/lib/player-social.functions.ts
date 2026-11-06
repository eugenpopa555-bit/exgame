import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { SOCIALS, socialUrl } from "@/lib/sponsor-links";

const target = z.object({ userId: z.string().uuid().nullish(), uid: z.string().regex(/^\d{5,15}$/).nullish() });

export const getPlayerSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => target.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("player_social_link", { ...(data.userId ? { _user: data.userId } : {}), ...(data.uid ? { _uid: data.uid } : {}) });
    if (error) throw error;
    return rows?.[0] ?? null;
  });

/** Saves the caller's single social account (one platform only); empty handle removes it. */
export const setMySocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ platform: z.enum(SOCIALS), handle: z.string().max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const handle = data.handle.trim();
    const table = context.supabase.from("player_socials");
    if (!handle) {
      const { error } = await table.delete().eq("user_id", context.userId);
      if (error) throw error;
      return { ok: true };
    }
    if (!socialUrl(data.platform, handle)) throw new Error("invalid_handle");
    const { error } = await table.upsert({ user_id: context.userId, platform: data.platform, handle, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
    return { ok: true };
  });
