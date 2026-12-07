import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getSharedProfile } from "@/lib/shared-profile.functions";
import { profileShareData, profileShareUrl } from "@/lib/profile-share";
import { GameProfileHeader } from "@/components/exg/GameProfileHeader";
import { PageHeader } from "@/components/exg/AppFrame";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/player/$uid")({
  staticData: { sitemap: false },
  loader: async ({ params }) => {
    if (!/^\d{5,15}$/.test(params.uid)) throw notFound();
    const p = await getSharedProfile({ data: { uid: params.uid } });
    if (!p) throw notFound();
    return p;
  },
  head: ({ loaderData: p, params }) => {
    const title = `${p?.nickname ?? "Profil Free Fire"} · EX GAMING`;
    const description = p ? `${profileShareData(p.uid, p.nickname).text} · LIKE: ${p.likes ?? "—"}` : "Profilul jucătorului în EX GAMING.";
    const url = /^\d{5,15}$/.test(params.uid) ? profileShareUrl(params.uid) : "https://exgame.app";
    const image = `${url.replace("/player/", "/api/public/profile-image/")}`;
    return { meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "profile" }, { property: "og:site_name", content: "EX GAMING" },
      { property: "og:url", content: url }, { name: "twitter:card", content: "summary_large_image" },
      ...(p ? [{ property: "og:image", content: image }, { name: "twitter:image", content: image }, { property: "og:image:width", content: "1200" }, { property: "og:image:height", content: "630" }] : [{ name: "robots", content: "noindex" }]),
    ], links: [{ rel: "canonical", href: url }] };
  },
  component: SharedPlayerPage,
});

function SharedPlayerPage() {
  const p = Route.useLoaderData();
  const { userId } = useAuth();
  const { lang } = useI18n();
  const ru = lang === "ru";
  return <>
    <PageHeader title={p.nickname ?? "Free Fire"} />
    <main className="space-y-4 px-4 pb-6">
      <GameProfileHeader clanVerified={p.clanVerified} nickname={p.nickname} uid={p.uid} clanName={p.clanName} region={p.region} level={p.level} likes={p.likes} avatar={p.avatar} banner={p.banner} registered guildId={p.guildId} />
      <img src={`/api/public/profile-image/${p.uid}`} alt={`${p.nickname ?? "Free Fire"} · UID ${p.uid} · LIKE ${p.likes ?? "—"}`} width={1200} height={630} className="w-full rounded border border-border" />
      {!userId && <Button asChild className="w-full"><Link to="/auth" search={{ next: `/player/${p.uid}` }}>{ru ? "Присоединиться к EX GAMING" : "Intră în EX GAMING"}</Link></Button>}
    </main>
  </>;
}