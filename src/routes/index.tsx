import { createFileRoute, Link } from "@tanstack/react-router";
import hero from "@/assets/hero-banner.jpg";
import { useI18n } from "@/lib/i18n";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { TrophyGemIcon } from "@/components/exg/icons";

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
  const { t } = useI18n();
  // Prize, round end and rankings come from the admin-configured backend (not connected yet).
  const prize = null as number | null;
  const endsAt = null as string | null;
  return (
    <>
      <PageHeader />
      <main className="space-y-5 px-4">
        <section className="relative overflow-hidden rounded-2xl border border-border">
          <img src={hero} alt="" width={1280} height={720} className="h-52 w-full object-cover object-right" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/60 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-end p-5">
            <p className="text-xs uppercase tracking-widest text-secondary">{t("community")}</p>
            <h1 className="mt-1 text-2xl uppercase">{t("weeklyPrize")}</h1>
            {prize ? (
              <p className="font-display text-4xl text-gold">
                {prize.toLocaleString("ro-RO")} <span className="text-lg">{t("diamonds")}</span>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{t("prizeNotSet")}</p>
            )}
          </div>
        </section>

        <section className="py-2">
          {endsAt && <p className="mb-2 text-center text-sm text-muted-foreground">{t("endsIn")}</p>}
          <Countdown endsAt={endsAt} />
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg">
            <TrophyGemIcon className="h-5 w-5 text-gold" /> {t("top3")}
          </h2>
          <EmptyState title={t("pointsUnavailable")} />
        </section>

        <section>
          <h2 className="mb-3 text-lg">{t("lastWinner")}</h2>
          <EmptyState title={t("noWinner")} />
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
