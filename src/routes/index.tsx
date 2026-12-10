import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { useCurrentRound, useServerOffset, useSettings } from "@/lib/data";
import { PageHeader } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { KwSection } from "@/components/exg/KwSection";
import { HOME_PRIZE_PLACES } from "@/lib/prize-display";
import { useAuth } from "@/lib/auth";
import { appEntryState } from "@/lib/app-entry";

export const Route = createFileRoute("/")({
  staticData: { sitemap: false },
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
  const state = appEntryState(ready, userId);
  if (state === "loading") return null; // The shared startup screen covers session restoration.
  if (state === "login") return <Navigate to="/auth" search={{ next: "/" }} replace />;
  return <Home />;
}

function Home() {
  const { t, lang } = useI18n();
  const offset = useServerOffset();
  const roundQuery = useCurrentRound();
  const round = roundQuery.data;
  const { data: settings } = useSettings();
  const activeRound = round && round.status === "active" ? round : null;
  const announcement = lang === "ru" ? settings?.announcement_ru : settings?.announcement_ro;

  return (
    <>
      <PageHeader />
      <main className="space-y-5 px-4">
        {announcement && <p className="soft-card soft-in px-5 py-3 text-sm">📣 {announcement}</p>}

        <section className="soft-in text-center">
          <PrizeSwap
            label={activeRound ? (lang === "ru" ? activeRound.title_ru : activeRound.title_ro) : t("weeklyPrize")}
          />
          {activeRound ? (
            <div className="mt-3">
              <p className="mb-2 text-xs text-muted-foreground">{t("endsIn")}</p>
              <Countdown endsAt={activeRound.ends_at} serverOffsetMs={offset} />
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{roundQuery.isError ? (lang === 'ru' ? 'Данные турнира временно недоступны.' : 'Datele turneului sunt temporar indisponibile.') : t("noRound")}</p>
          )}
        </section>

        <KwSection />

        <section className="soft-card soft-row soft-in" style={{ ["--i" as string]: 3 }}>
          <span className="soft-row-icon" aria-hidden>⚠️</span>
          <div className="min-w-0">
            <h2 className="font-sans text-base font-bold normal-case tracking-normal">{t("important")}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{t("botWarningFull")}</p>
          </div>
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
    <div className="relative mt-2 grid min-h-24 items-center text-center">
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
