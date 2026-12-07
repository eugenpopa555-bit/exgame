import { createFileRoute } from "@tanstack/react-router";

// Public winner card: only nickname/avatar/UID already shown on public profile links plus the prize amount.
export const Route = createFileRoute("/api/public/prize-image/$id")({
  staticData: { sitemap: false },
  server: { handlers: { GET: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new Response("Not found", { status: 404 });
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data } = await db.from("game_prizes").select("diamonds, game, ff_uid").eq("id", params.id).is('prize_label',null).in('game',['lucky-wheel','diamond-racing']).maybeSingle();
    if (!data?.ff_uid) return new Response("Not found", { status: 404 });
    const { readSharedProfile } = await import("@/lib/shared-profile.server");
    const p = await readSharedProfile(data.ff_uid);
    if (!p) return new Response("Not found", { status: 404 });
    const { renderProfileImage } = await import("@/lib/profile-image.server");
    const bytes = await renderProfileImage(p, { diamonds: data.diamonds, game: data.game === "lucky-wheel" ? "ROATA NOROCULUI · EX GAMING" : "EX DIAMOND RACING · EX GAMING" });
    return new Response(bytes, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=600", "X-Content-Type-Options": "nosniff" } });
  } } },
});
