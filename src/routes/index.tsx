import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { useCurrentRound, useServerOffset, useSettings } from "@/lib/data";
import { PageHeader } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { KwSection } from "@/components/exg/KwSection";
import { HOME_PRIZE_PLACES } from "@/lib/prize-display";
import { useAuth } from "@/lib/auth";
import { appEntryState } from "@/lib/app-entry";
import heroSide from "@/assets/hero-side.jpg";
import shopEntry from "@/assets/winter-shop-frame.jpg";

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
  component: HomeEntry,
});

function HomeEntry() {
  const { ready, userId } = useAuth();
  const { t } = useI18n();
  const state = appEntryState(ready, userId);
  if (state === "loading") return (
    <div role="status" aria-label={t("loading")} className="grid min-h-dvh place-items-center">
      <span className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-primary motion-reduce:animate-none" />
    </div>
  );
  if (state === "login") return <Navigate to="/auth" search={{ next: "/" }} replace />;
  return <Home />;
}

function Home() {
  const { t, lang } = useI18n();
  const offset = useServerOffset();
  const { data: round } = useCurrentRound();
  const { data: settings } = useSettings();
  const activeRound = round && round.status === "active" ? round : null;
  const announcement = lang === "ru" ? settings?.announcement_ru : settings?.announcement_ro;

  return (
    <>
      <PageHeader />
      <main className="space-y-5 px-4">
        {announcement && <p className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm">📣 {announcement}</p>}

        <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
          <img
            src={heroSide}
            alt=""
            width={1152}
            height={576}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/80 to-background/40" />
          <div className="relative p-5 md:p-7">
            {/* Text over the image background */}
            <div className="text-center">
              <PrizeSwap
                label={activeRound ? (lang === "ru" ? activeRound.title_ru : activeRound.title_ro) : t("weeklyPrize")}
              />
              {activeRound ? (
                <>
                  <div className="mt-4 inline-block rounded-xl border border-border bg-background/70 px-4 py-3 backdrop-blur-sm">
                    <p className="mb-1 text-xs text-muted-foreground">{t("endsIn")}</p>
                    <Countdown endsAt={activeRound.ends_at} serverOffsetMs={offset} />
                  </div>
                  <div className="mt-4 flex flex-wrap justify-center gap-3 md:justify-start">
                    <Link to="/turneu" className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-glow transition-transform active:scale-95">
                      {t("tournament")}
                    </Link>
                    <Link to="/clanuri" className="rounded-full border border-border bg-background/50 px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/60">
                      {t("clans")}
                    </Link>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">{t("noRound")}</p>
              )}
            </div>
          </div>
        </section>

        <Link to="/shop" aria-label={t("shopButton")} className="winter-shop-entry block transition-transform active:scale-[.98]">
          <img src={shopEntry} alt="" width={1536} height={512} className="block h-auto w-full" />
          <span className="winter-entry-label" lang={lang}>
            <span>{lang === "ru" ? "МАГАЗИН" : "MAGAZIN"}</span>
            <strong>{lang === "ru" ? "АЛМАЗОВ" : "DIAMANTE"}</strong>
          </span>
        </Link>

        <KwSection />

        <section className="glass-card border-l-4 border-l-destructive p-4">
          <h2 className="text-sm uppercase tracking-widest text-destructive">{t("important")}:</h2>
          <p className="mt-1.5 text-sm">{t("botWarningFull")}</p>
        </section>
      </main>
    </>
  );
}

const CYCLE_MS = 3200;

function PrizeSwap({ label }: { label: string }) {
  const { t } = useI18n();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase((value) => (value + 1) % (HOME_PRIZE_PLACES.length + 1)), CYCLE_MS);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="relative mt-4 grid min-h-28 items-center text-center">
      <span
        aria-hidden={phase !== 0}
        className={`prize-swap col-start-1 row-start-1 text-2xl uppercase md:text-3xl ${phase === 0 ? "prize-shown" : "prize-hidden"}`}
      >
        {label}
      </span>
      {HOME_PRIZE_PLACES.map(({ place, diamonds }) => (
        <span
          key={place}
          aria-hidden={phase !== place}
          className={`prize-swap col-start-1 row-start-1 flex flex-col items-center gap-2 ${phase === place ? "prize-shown" : "prize-hidden"}`}
        >
          <span className={`font-display text-xs uppercase ${place === 1 ? "text-gold" : place === 2 ? "text-silver" : "text-bronze"}`}>
            {t("place")} {place}
          </span>
          <span className="inline-flex items-center justify-center gap-3 font-display text-4xl md:text-5xl">
            <span className="prize-amount text-gold">{diamonds}</span>
            <span className="gem" role="img" aria-label={t("diamonds")}>💎</span>
          </span>
        </span>
      ))}
    </div>
  );
}
