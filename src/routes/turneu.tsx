import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { fmtDate, useCurrentRound, useRankedClans, useServerOffset, useWinners } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { EmptyState, SettingsMenu } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { StoredAvatar } from "@/components/exg/Img";
import type { Database } from "@/integrations/supabase/types";
import { CrownGroupIcon, FfCup } from "@/components/exg/icons";

type ClanRow = Database["public"]["Tables"]["clans"]["Row"];

export const Route = createFileRoute("/turneu")({
  head: () => ({
    meta: [
      { title: "Turneu și clasament — EX GAMING" },
      { name: "description", content: "Podiumul, clasamentul clanurilor, premiul activ și istoricul câștigătorilor." },
      { property: "og:title", content: "Turneu și clasament — EX GAMING" },
      { property: "og:description", content: "Podiumul, clasamentul clanurilor, premiul activ și istoricul câștigătorilor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Tournament,
});

function Tournament() {
  const { t, lang } = useI18n();
  const offset = useServerOffset();
  const { data: clans } = useRankedClans();
  const { data: round } = useCurrentRound();
  const { data: winners } = useWinners();
  const ranked = (clans ?? []).filter((c) => c.points_status === "verified" && c.points != null);
  const podium = [ranked[1], ranked[0], ranked[2]];
  const loc = lang === "ru" ? "ru-RU" : "ro-RO";

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-center gap-2">
          <Link to="/" aria-label={t("back")} className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-border bg-card text-xl transition-colors hover:border-primary/60">
            ‹
          </Link>
          <div className="flex min-w-0 flex-1 flex-col items-center">
            <CrownGroupIcon className="mb-0.5 h-5 w-5" />
            <h1 className="truncate font-display text-base uppercase tracking-wide text-glow">{t("clanRanking")}</h1>
          </div>
          <SettingsMenu />
        </div>
      </header>

      <main className="space-y-6 px-4 pb-10">
        {ranked.length ? (
          <section className="rounded-2xl border border-border bg-gradient-to-b from-primary/15 via-transparent to-transparent px-3 pb-5 pt-4">
            <div className="grid grid-cols-3 items-end gap-2">
              {podium.map((c, i) => {
                if (!c) return <div key={i} />;
                const place = i === 1 ? 1 : i === 0 ? 2 : 3;
                const tone = place === 1 ? "var(--gold)" : place === 2 ? "var(--silver)" : "var(--bronze)";
                return (
                  <Link key={c.id} to="/clan/$id" params={{ id: c.id }} className="flex flex-col items-center text-center transition-transform active:scale-95">
                    <FfCup tone={tone} label={String(place)} className={`drop-shadow-lg ${place === 1 ? "h-28 w-24" : "h-20 w-16"}`} />
                    <p className="mt-2 w-full truncate text-sm font-semibold">{c.name ?? t("unnamed")}</p>
                    <span className="mt-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-semibold" style={{ color: tone }}>
                      {c.points!.toLocaleString(loc)} {t("points")}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : (
          <EmptyState title={t("pointsUnavailable")} hint={t("rankHint")} />
        )}

        {ranked.length > 0 && (
          <section className="glass-card overflow-hidden">
            <div className="grid grid-cols-[2.75rem_1fr_auto] gap-2 border-b border-border bg-background/40 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              <span>#</span>
              <span>{t("tableClan")}</span>
              <span className="text-right">{t("tablePoints")}</span>
            </div>
            <ul className="divide-y divide-border">
              {ranked.map((c, i) => {
                const place = i + 1;
                const tone = place === 1 ? "var(--gold)" : place === 2 ? "var(--silver)" : place === 3 ? "var(--bronze)" : "var(--muted-foreground)";
                return (
                  <li key={c.id}>
                    <Link to="/clan/$id" params={{ id: c.id }} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-2 px-4 py-3 transition-colors hover:bg-muted/40">
                      <span className="grid h-7 w-7 place-items-center justify-self-center rounded-full font-display text-xs" style={{ color: tone, border: `1.5px solid ${tone}` }}>
                        {place}
                      </span>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className="h-8 w-8" />
                        <p className="min-w-0 truncate text-sm font-semibold">{c.name ?? t("unnamed")}</p>
                      </div>
                      <div className="whitespace-nowrap text-right">
                        <span className="font-display text-sm text-gold">{c.points!.toLocaleString(loc)}</span>
                        <span className="ml-1 text-[11px] text-muted-foreground">{t("points")}</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <YourClanCard ranked={ranked} />

        <section className="glass-card space-y-3 p-5">
          <h2 className="text-lg text-gold">{t("activePrize")}</h2>
          {round ? (
            <div className="text-sm">
              <p className="font-semibold">{lang === "ru" ? round.title_ru : round.title_ro}</p>
              <p className="text-gold">
                {round.prize_diamonds.toLocaleString()} {t("diamonds")}
              </p>
              <p className="text-muted-foreground">
                {fmtDate(round.starts_at, lang)} → {fmtDate(round.ends_at, lang)} ({round.timezone}) · {t(`round_${round.status}` as "round_active")}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("prizeNotSet")}</p>
          )}
          {round?.status === "active" ? <Countdown endsAt={round.ends_at} serverOffsetMs={offset} /> : <p className="text-center text-muted-foreground">{t("noRound")}</p>}
          <p className="text-sm text-destructive">{t("botWarning")}</p>
        </section>

        <section>
          <h2 className="mb-3 text-lg">🏆 {t("lastWinner")}</h2>
          {winners?.[0]?.clan ? (
            <div className="glass-card flex items-center gap-4 p-4">
              <StoredAvatar bucket="clan-logos" path={winners[0].clan.logo_url} fallback={winners[0].clan.name ?? "CL"} className="h-14 w-14" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg">{winners[0].clan.name}</p>
                <p className="text-sm text-gold">
                  {winners[0].points != null ? `${winners[0].points.toLocaleString()} ${t("points")} · ` : ""}
                  {winners[0].prize_diamonds} {t("diamonds")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{t("congrats")}</p>
              </div>
            </div>
          ) : (
            <EmptyState title={t("noWinner")} />
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg">{t("winnersHistory")}</h2>
          {winners?.length ? (
            <ul className="glass-card divide-y divide-border">
              {winners.map((w) => (
                <li key={w.id} className="flex items-center gap-3 px-4 py-3">
                  <StoredAvatar bucket="clan-logos" path={w.clan?.logo_url} fallback={w.clan?.name ?? "CL"} className="h-9 w-9" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate font-semibold">{w.clan?.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {fmtDate(w.period_start, lang)} → {fmtDate(w.period_end, lang)}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-gold">
                      {w.prize_diamonds} 💎{w.points != null && ` · ${w.points.toLocaleString()}`}
                    </p>
                    <p className="text-muted-foreground">{t(`status_${w.status}` as "status_confirmed")}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t("noWinner")} />
          )}
        </section>
      </main>
    </>
  );
}

function YourClanCard({ ranked }: { ranked: ClanRow[] }) {
  const { t, lang } = useI18n();
  const { membership } = useAuth();
  const loc = lang === "ru" ? "ru-RU" : "ro-RO";
  const clan = membership?.status === "active" && membership.clan?.status === "approved" ? membership.clan : null;
  const idx = clan ? ranked.findIndex((c) => c.id === clan.id) : -1;
  const leaderPts = ranked[0]?.points ?? null;
  const myRow = idx >= 0 ? ranked[idx] : undefined;
  const pct = myRow && leaderPts ? Math.round(((myRow.points ?? 0) / leaderPts) * 100) : null;

  return (
    <section className="glass-card border border-primary/40 shadow-glow">
      <h2 className="px-4 pt-4 text-sm font-semibold uppercase tracking-widest text-primary">{t("yourClan")}</h2>
      <div className="p-4 pt-2">
        {clan ? (
          idx >= 0 ? (
            <div className="flex items-center gap-3">
              <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} className="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 truncate font-display">{clan.name ?? t("unnamed")}</p>
                  <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
                    {t("place")} {idx + 1}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gold">
                  {(myRow?.points ?? 0).toLocaleString(loc)} {t("points")}
                </p>
                {pct != null && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-gradient-to-r from-primary to-secondary" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground">{pct}%</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("pointsUnavailable")}</p>
          )
        ) : (
          <p className="text-sm text-muted-foreground">{membership ? t("noClan") : t("guestHint")}</p>
        )}
      </div>
    </section>
  );
}
