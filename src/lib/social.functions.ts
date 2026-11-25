import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { socialUpload, socialDescription, type SocialItem, type SocialComment } from "./social";
import { decodeRepostPreview, repostPreview } from "./social-repost";
export const readSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        kind: z.enum(["story", "post"]),
        before: z.string().datetime().nullable().optional(),
        id: z.string().uuid().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_read", {
      _kind: data.kind,
      ...(data.before ? { _before: data.before } : {}),
      ...(data.id ? { _id: data.id } : {}),
    });
    if (r.error) throw new Error("Conținut indisponibil");
    return (r.data ?? []) as unknown as SocialItem[];
  });
export const beginSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => socialUpload.parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_begin", {
      _kind: data.kind,
      _mime: data.mime,
      _bytes: data.bytes,
    });
    if (r.error) throw new Error("Încărcarea nu a putut începe");
    return r.data as { id: string; path: string };
  });
export const publishSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => {
    const v = z
      .object({ id: z.string().uuid(), kind: z.enum(["story", "post"]), description: z.string() })
      .parse(d);
    return { ...v, description: socialDescription(v.kind, v.description) };
  })
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_publish", {
      _id: data.id,
      _description: data.description,
    });
    if (r.error) throw new Error("Publicarea nu a fost confirmată. Încearcă din nou.");
    return r.data;
  });
export const actSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["like", "repost", "comment", "delete", "report", "block"]),
        body: z.string().max(1000).optional(),
        preview: repostPreview,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.action === "repost" && data.preview) {
      const visible = await context.supabase.rpc("social_read", { _kind: "post", _id: data.id });
      const item = ((visible.data ?? []) as unknown as SocialItem[])[0];
      if (visible.error || !item || item.kind !== "post") throw new Error("Postare indisponibilă");
      if (!item.reposted) {
        const bytes = decodeRepostPreview(data.preview);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const path = `${item.author.id}/${item.id}/${context.userId}.repost.jpg`;
        const uploaded = await supabaseAdmin.storage.from("social-media").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
        if (uploaded.error) console.error("Repost preview unavailable", uploaded.error.message);
      }
    }
    const r = await context.supabase.rpc("social_action", {
      _id: data.id,
      _action: data.action,
      _body: data.body ?? "",
    });
    if (r.error) throw new Error("Acțiunea nu a putut fi salvată");
    return r.data;
  });
export const readSocialComments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({ id: z.string().uuid(), before: z.string().datetime().nullable().optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_read_comments", {
      _item: data.id,
      ...(data.before ? { _before: data.before } : {}),
    });
    if (r.error) throw new Error("Comentarii indisponibile");
    return (r.data ?? []) as unknown as SocialComment[];
  });
export const deleteSocialComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_comment_delete", { _id: data.id });
    if (r.error) throw new Error("Nu s-a putut șterge");
  });
export const moderateSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), remove: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_moderate", {
      _report: data.id,
      _remove: data.remove,
    });
    if (r.error) throw new Error("Interzis");
  });
export const readLikedSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const likes = await context.supabase
      .from("social_interactions")
      .select("item_id,created_at")
      .eq("user_id", context.userId)
      .eq("kind", "like")
      .order("created_at", { ascending: false })
      .limit(40);
    if (likes.error) throw new Error("Conținut indisponibil");
    const items: SocialItem[] = [];
    for (const l of likes.data ?? []) {
      const r = await context.supabase.rpc("social_read", { _kind: "post", _id: l.item_id });
      if (r.error) throw new Error('Conținut indisponibil');
      const found = ((r.data ?? []) as unknown as SocialItem[])[0];
      if (found && found.kind === "post") items.push(found);
    }
    return items;
  });
export const editSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z
      .object({
        target: z.enum(["post", "comment"]),
        id: z.string().uuid(),
        body: z.string().max(2200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r =
      data.target === "post"
        ? await context.supabase.rpc("social_edit_post", { _id: data.id, _description: data.body })
        : await context.supabase.rpc("social_comment_edit", { _id: data.id, _body: data.body });
    if (r.error) throw new Error("Nu s-a putut edita");
  });
export const likeSocialComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("social_comment_like", { _id: data.id });
    if (r.error) throw new Error("Acțiunea nu a putut fi salvată");
    return r.data as boolean;
  });
