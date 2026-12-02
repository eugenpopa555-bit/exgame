import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Signs display URLs for profile photos and clan logos. Storage itself is closed to direct reads;
// only signed-in players can ask, and only paths currently used by a profile or an approved clan can be signed.
const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|gif|png|jpe?g)$/i;

export const signMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { bucket: string; paths: string[] }) => {
    const bucket = d.bucket === "avatars" || d.bucket === "clan-logos" ? d.bucket : null;
    if (!bucket) throw new Error("invalid bucket");
    const paths = Array.from(new Set((Array.isArray(d.paths) ? d.paths : []).filter((p) => typeof p === "string" && PATH_RE.test(p)))).slice(0, 50);
    return { bucket, paths };
  })
  .handler(async ({ data }) => {
    if (!data.paths.length) return {} as Record<string, string>;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const references =
      data.bucket === "avatars"
        ? await supabaseAdmin.from("profiles").select("avatar_url").in("avatar_url", data.paths)
        : await supabaseAdmin.from("clans").select("logo_url").eq("status", "approved").in("logo_url", data.paths);
    if (references.error) throw new Error('Media temporarily unavailable');
    const used = (references.data ?? []).flatMap(row => 'avatar_url' in row ? [row.avatar_url] : [row.logo_url]);
    const allowed = (used ?? []).filter((p): p is string => !!p);
    if (!allowed.length) return {} as Record<string, string>;
    const { data: signed, error } = await supabaseAdmin.storage.from(data.bucket).createSignedUrls(allowed, 3600);
    if (error) throw new Error('Media temporarily unavailable');
    const out: Record<string, string> = {};
    for (const s of signed ?? []) {
      if (s.error) throw new Error('Media temporarily unavailable');
      if (s.path && s.signedUrl) out[s.path] = s.signedUrl;
    }
    return out;
  });
