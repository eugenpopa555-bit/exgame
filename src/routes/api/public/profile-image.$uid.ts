import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/profile-image/$uid")({
  staticData: { sitemap: false },
  server: { handlers: { GET: async ({ params }) => {
    if (!/^\d{5,15}$/.test(params.uid)) return new Response("Not found", { status: 404 });
    const { readSharedProfile } = await import("@/lib/shared-profile.server");
    const p = await readSharedProfile(params.uid);
    if (!p) return new Response("Not found", { status: 404 });
    const { renderProfileImage } = await import("@/lib/profile-image.server");
    const bytes = await renderProfileImage(p);
    return new Response(bytes, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
  } } },
});