import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { useCurrentRound, useRankedClans, useServerOffset, useSettings, useWinners } from "@/lib/data";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { TrophyGemIcon } from "@/components/exg/icons";
import { StoredAvatar } from "@/components/exg/Img";
import { useSignedUrl } from "@/lib/storage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EX GAMING — Comunitatea clanurilor Free Fire" },
      { name: "description", content: "Turneu săptămânal pentru clanurile Free Fire: premii, clasament oficial și chat de clan." },
      { property: "og:title", content: "EX GAMING — Comunitatea clanurilor Free Fire" },
      { property: "og:description", content: "Turneu săptămânal pentru clanurile Free Fire: premii, clasament oficial și chat de clan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { t, lang } = useI18n();
  const offset = useServerOffset();
  const { data: round } = useCurrentRound();
  const { data: clans } = useRankedClans();
  const { data: winners } = useWinners();
  const { data: settings } = useSettings();
  const top = (clans ?? []).filter((c) => c.points_status === "verified" && c.points != null).slice(0, 3);
  const last = winners?.[0];
  const activeRound = round && round.status === "active" ? round : null;
  const heroUrl = useSignedUrl("site-media", settings?.hero_image_path);
  const announcement = lang === "ru" ? settings?.announcement_ru : settings?.announcement_ro;

  return (
    <>
      <PageHeader />
      <main className="space-y-5 px-4">
        {announcement && <p className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm">📣 {announcement}</p>}

        <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(124,58,237,0.25),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(59,130,246,0.18),transparent_55%)]" />
          <div className="relative grid gap-5 p-5 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-6 md:p-7">
            {/* Text — first (left on desktop, top on mobile) */}
            <div className="text-center md:text-left">
              <p className="text-xs uppercase tracking-widest text-secondary">{t("community")}</p>
              <h1 className="mt-1 text-2xl uppercase md:text-3xl">{activeRound ? (lang === "ru" ? activeRound.title_ru : activeRound.title_ro) : t("weeklyPrize")}</h1>
              {activeRound ? (
                <>
                  <p className="mt-2 font-display text-4xl text-gold md:text-5xl">
                    {activeRound.prize_diamonds.toLocaleString(lang === "ru" ? "ru-RU" : "ro-RO")} <span className="text-lg">{t("diamonds")}</span>
                  </p>
                  <div className="mt-4 inline-block rounded-xl border border-border bg-background/60 px-4 py-3">
                    <p className="mb-1 text-xs text-muted-foreground">{t("endsIn")}</p>
                    <Countdown endsAt={activeRound.ends_at} serverOffsetMs={offset} />
                  </div>
                  <div className="mt-4 flex flex-wrap justify-center gap-3 md:justify-start">
                    <Link to="/turneu" className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-glow transition-transform active:scale-95">
                      {t("fullRules")}
                    </Link>
                    <Link to="/clanuri" className="rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/60">
                      {t("clans")}
                    </Link>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">{t("noRound")}</p>
              )}
            </div>

            {/* Image — second (right on desktop, below on mobile) */}
            {settings?.hero_image_path && (
              <div className="order-2 md:order-none">
                {heroUrl ? (
                  <img
                    src={heroUrl}
                    alt="EX GAMING"
                    width={settings.hero_width ?? undefined}
                    height={settings.hero_height ?? undefined}
                    className="mx-auto block h-auto max-h-[46vh] w-auto max-w-full rounded-xl border border-border shadow-glow md:max-h-[340px]"
                  />
                ) : (
                  <div style={{ aspectRatio: `${settings.hero_width ?? 16} / ${settings.hero_height ?? 9}` }} className="w-full animate-pulse rounded-xl bg-muted" />
                )}
              </div>
            )}
          </div>
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg">
            <TrophyGemIcon className="h-5 w-5 text-gold" /> {t("top3")}
          </h2>
          {top.length ? (
            <ol className="glass-card divide-y divide-border">
              {top.map((c, i) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-5 font-display text-gold">{i + 1}</span>
                  <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className="h-9 w-9" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                  <span className="text-sm text-gold">{c.points!.toLocaleString()}</span>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title={t("pointsUnavailable")} />
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg">🏆 {t("lastWinner")}</h2>
          {last?.clan ? (
            <div className="glass-card flex items-center gap-4 p-4">
              <StoredAvatar bucket="clan-logos" path={last.clan.logo_url} fallback={last.clan.name ?? "CL"} className="h-14 w-14" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg">{last.clan.name}</p>
                <p className="text-sm text-gold">
                  {last.points != null ? `${last.points.toLocaleString()} ${t("points")} · ` : ""}
                  {last.prize_diamonds} {t("diamonds")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{t("congrats")}</p>
              </div>
            </div>
          ) : (
            <EmptyState title={t("noWinner")} />
          )}
        </section>

        <section className="glass-card p-5">
          <h2 className="text-lg">{t("rules")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("rulesSummary")}</p>
          <p className="mt-2 text-sm text-destructive">{t("botWarning")}</p>
          <Link to="/turneu" className="mt-4 inline-flex rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-glow">
            {t("fullRules")}
          </Link>
        </section>
      </main>
    </>
  );
}
