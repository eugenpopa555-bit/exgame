import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { fmtDate, useCurrentRound, useServerOffset, useWinners } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { EmptyState, SettingsMenu } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { StoredAvatar } from "@/components/exg/Img";
import { useEffect, useRef } from "react";
import { ArrowUpRight, ChevronDown, Crown, LoaderCircle } from "lucide-react";
import { BackButton } from "@/components/exg/BackButton";
import { Button } from "@/components/ui/button";
import { useTournamentRanking, useClanStanding } from "@/lib/tournament-data";
import arena from "@/assets/tournament-arena.jpg";
import { FfCup } from "@/components/exg/icons";
import { NewYearGarland } from "@/components/exg/NewYearDecor";



export const Route = createFileRoute("/turneu")({
  staticData: { sitemap: false },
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
  const ranking = useTournamentRanking();
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = sentinel.current;
    if (!target || !ranking.hasNextPage || ranking.isFetchingNextPage || ranking.isError) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void ranking.fetchNextPage();
    }, { rootMargin: "240px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [ranking.hasNextPage, ranking.isFetchingNextPage, ranking.isError, ranking.fetchNextPage]);
  const roundQuery = useCurrentRound(), winnersQuery = useWinners();
  const round = roundQuery.data, winners = winnersQuery.data;
  const unavailable = lang === 'ru' ? 'Данные временно недоступны.' : 'Datele sunt temporar indisponibile.';
  const emptyWinners = winnersQuery.isError ? unavailable : winnersQuery.isPending ? t('loading') : t('noWinner');
  const ranked = ranking.data?.pages.flatMap(page => page.rows) ?? [];
  const podium = [ranked[1], ranked[0], ranked[2]];
  const loc = lang === "ru" ? "ru-RU" : "ro-RO";

  return (
    <>
      <header className="tournament-heading winter-garland-header sticky top-0 z-30 px-3 pb-3 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur">
        <NewYearGarland />
        <div className="flex items-center gap-2">
          <BackButton />
          <div className="flex min-w-0 flex-1 flex-col items-center">
            <Crown className="mb-1 h-6 w-6 text-primary" />
            <h1 className="text-center font-display text-base uppercase text-glow">{t("clanRanking")}</h1>
          </div>
          <SettingsMenu />
        </div>
      </header>

      <main className="space-y-6 px-3 pb-[calc(14rem+env(safe-area-inset-bottom))]">
        <section className="tournament-podium relative isolate -mx-3 overflow-hidden px-3 pb-5 pt-5">
          <img src={arena} alt="" width={1152} height={768} className="absolute inset-0 -z-20 h-full w-full object-cover" />
          {ranked.length > 0 && <div className="tournament-arena-shade absolute inset-0 -z-10" />}

          {ranked.length ? (
            <div className="grid grid-cols-3 items-end gap-2">
              {podium.map((c, i) => {
                const place = i === 1 ? 1 : i === 0 ? 2 : 3;
                const tone = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
                if (!c || c.points === null) return <div key={place} />;
                return (
                  <Link key={c.id} to="/clan/$id" params={{ id: c.id }} className={`podium-entry podium-${tone} flex min-w-0 flex-col items-center text-center`}>
                    <FfCup tone={`var(--${tone})`} label={String(place)} className={place === 1 ? "podium-cup h-36 w-28" : "podium-cup h-28 w-24"} />
                    <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className="h-10 w-10 border-2 border-current" />
                    <p className="mt-2 line-clamp-2 w-full break-words text-sm font-semibold text-foreground">{c.name ?? t("unnamed")}</p>
                    <p className="mt-1 font-display text-sm">{c.points.toLocaleString(loc)}</p>
                    <span className="text-[11px] text-foreground/80">{t("points")} · #{place}</span>
                  </Link>
                );
              })}
            </div>
          ) : null}
        </section>

        {ranked.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-4 text-center">
            <p role={ranking.isError ? "alert" : "status"} className="text-sm font-semibold">{ranking.isPending ? t("loading") : ranking.isError ? t("error") : t("pointsUnavailable")}</p>
            {ranking.isError && <Button variant="outline" size="sm" onClick={() => ranking.refetch()}>{t("check")}</Button>}
          </div>
        )}

        {ranked.length > 0 && (
          <section className="ranking-table overflow-hidden rounded-lg border border-secondary/40">
            <div className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-2 border-b border-secondary/40 bg-muted/60 px-3 py-2 text-xs font-semibold text-muted-foreground">
              <span className="text-center">#</span><span>{t("tableClan")}</span><span>{t("tablePoints")}</span>
            </div>
            <ol className="divide-y divide-border">
              {ranked.map((c, i) => (
                <li key={c.id} className={i < 3 ? `ranking-${["gold", "silver", "bronze"][i]}` : ""}>
                  <Link to="/clan/$id" params={{ id: c.id }} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 transition-colors hover:bg-muted/40">
                    <span className="text-center font-display text-sm">{i + 1}</span>
                    <div className="flex min-w-0 items-center gap-2">
                      <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className="h-8 w-8 shrink-0" />
                      <p className="min-w-0 break-words text-sm font-semibold text-foreground">{c.name ?? t("unnamed")}</p>
                    </div>
                    <span className="font-display text-sm text-foreground">{c.points?.toLocaleString(loc)}</span>
                  </Link>
                </li>
              ))}
            </ol>
            <div ref={sentinel} className="flex min-h-10 items-center justify-center">
              {ranking.hasNextPage && <Button variant="ghost" size="sm" disabled={ranking.isFetchingNextPage} onClick={() => ranking.fetchNextPage()}>
                {ranking.isFetchingNextPage ? <LoaderCircle className="animate-spin" /> : <ChevronDown />}{t("rankingMore")}
              </Button>}
            </div>
            {ranking.isFetchNextPageError && <p role="alert" className="px-3 pb-3 text-center text-sm text-destructive">{t("error")}</p>}
          </section>
        )}

        <section className="space-y-3 border-t border-border py-4">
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
            <p className="text-sm text-muted-foreground">{roundQuery.isError ? unavailable : roundQuery.isPending ? t('loading') : t("prizeNotSet")}</p>
          )}
          {round?.status === "active" ? <Countdown endsAt={round.ends_at} serverOffsetMs={offset} /> : !roundQuery.isError && !roundQuery.isPending && <p className="text-center text-muted-foreground">{t("noRound")}</p>}
          <p className="text-sm text-destructive">{t("botWarning")}</p>
        </section>

        <section>
          <h2 className="mb-3 text-lg">🏆 {t("lastWinner")}</h2>
          {winnersQuery.isError && <Button variant="outline" size="sm" disabled={winnersQuery.isFetching} onClick={() => void winnersQuery.refetch()}>{lang === 'ru' ? 'Повторить' : 'Reîncearcă'}</Button>}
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
            <EmptyState title={emptyWinners} />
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
            <EmptyState title={emptyWinners} />
          )}
        </section>
      </main>
      <YourClanCard />
    </>
  );
}

function YourClanCard() {
  const { t, lang } = useI18n();
  const { membership, ledClan } = useAuth();
  const clan = ledClan?.status === "approved" ? ledClan : membership?.status === "active" && membership.clan?.status === "approved" ? membership.clan : null;
  const standing = useClanStanding(clan?.id);
  const loc = lang === "ru" ? "ru-RU" : "ro-RO";
  const result = standing.data;
  return (
    <aside aria-label={t("yourClan")} className="own-clan-dock fixed inset-x-0 z-40 mx-auto w-full max-w-md px-3">
      <div className="own-clan-bar rounded-2xl">
        <NewYearGarland />
        {clan ? (
          <div className="flex items-center gap-3">
            <StoredAvatar bucket="clan-logos" path={clan.logo_url} fallback={clan.name ?? "CL"} className="h-10 w-10 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-muted-foreground">{t("yourClan")}</span>
                {result && <span className="text-primary">{t("place")} #{result.place}</span>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <p className="min-w-0 break-words text-sm font-semibold">{clan.name ?? t("unnamed")}</p>
                {result && <p className="text-xs text-gold">{result.clan.points?.toLocaleString(loc)} {t("points")}</p>}
              </div>
              {result ? <>
                <progress className="ranking-progress mt-1 block h-1 w-full" max={100} value={result.percent} aria-label={t("rankingGap")} />
                <p className="text-xs leading-relaxed text-muted-foreground">{result.place === 1 ? t("rankingFirst") : result.gap === 0 ? t("rankingTie") : `${result.gap.toLocaleString(loc)} ${t("rankingGap")}`}</p>
              </> : <p role="status" className="text-xs leading-relaxed text-muted-foreground">{standing.isPending ? t("loading") : standing.isError ? t("error") : t("pointsUnavailable")}</p>}
            </div>
            <Link to="/clan/$id" params={{ id: clan.id }} aria-label={t("myClan")} className="own-clan-open">
              <ArrowUpRight className="h-5 w-5" aria-hidden />
            </Link>
          </div>
        ) : <p className="text-center text-sm leading-relaxed text-muted-foreground">{t("rankingJoin")}</p>}
      </div>
    </aside>
  );
}
