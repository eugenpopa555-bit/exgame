import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const target = z.object({ userId: z.string().uuid().nullish(), uid: z.string().regex(/^\d{5,15}$/).nullish() });

export const getFollowState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => target.parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("player_follow_state", { ...(data.userId ? { _user: data.userId } : {}), ...(data.uid ? { _uid: data.uid } : {}) });
    if (error) throw error;
    return rows?.[0] ?? null;
  });

export const setPlayerFollow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid(), follow: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId) throw new Error("invalid_player");
    const { data: rows, error: stateError } = await context.supabase.rpc("player_follow_state", { _user: data.userId });
    if (stateError) throw stateError;
    if (!rows?.length) throw new Error("invalid_player");
    const query = context.supabase.from("player_follows");
    const { error } = data.follow
      ? await query.upsert({ follower_id: context.userId, followed_id: data.userId }, { onConflict: "follower_id,followed_id", ignoreDuplicates: true })
      : await query.delete().eq("follower_id", context.userId).eq("followed_id", data.userId);
    if (error) throw error;
    return { ok: true };
  });