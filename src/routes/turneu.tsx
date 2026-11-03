import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { fmtDate, useCurrentRound, useRankedClans, useServerOffset, useSettings, useWinners } from "@/lib/data";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";
import { StoredAvatar } from "@/components/exg/Img";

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
  const { data: settings } = useSettings();
  const ranked = (clans ?? []).filter((c) => c.points_status === "verified" && c.points != null);
  const podium = [ranked[1], ranked[0], ranked[2]];
  const rules = lang === "ru" ? settings?.rules_ru : settings?.rules_ro;

  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <h1 className="text-center text-2xl">{t("clanRanking")}</h1>
        <h2 className="text-center text-sm uppercase tracking-widest text-gold">{t("top3")}</h2>
        {ranked.length ? (
          <div className="grid grid-cols-3 items-end gap-2">
            {podium.map((c, i) =>
              c ? (
                <div key={c.id} className="flex flex-col items-center text-center">
                  <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className={i === 1 ? "h-16 w-16 border-2 border-gold" : "h-12 w-12"} />
                  <p className="mt-1 w-full truncate text-xs font-semibold">{c.name}</p>
                  <p className="text-xs text-gold">{c.points!.toLocaleString()}</p>
                  <div className={`mt-1 w-full rounded-t-xl bg-gradient-to-t from-primary/10 to-primary/40 font-display ${i === 1 ? "h-24" : i === 0 ? "h-16" : "h-12"} grid place-items-center text-2xl`}>
                    {i === 1 ? 1 : i === 0 ? 2 : 3}
                  </div>
                </div>
              ) : (
                <div key={i} />
              ),
            )}
          </div>
        ) : (
          <EmptyState title={t("pointsUnavailable")} hint={t("rankHint")} />
        )}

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

        {!!clans?.length && (
          <ul className="glass-card divide-y divide-border">
            {clans.map((c, i) => (
              <li key={c.id}>
                <Link to="/clan/$id" params={{ id: c.id }} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-5 text-sm text-muted-foreground">{c.points_status === "verified" ? i + 1 : "–"}</span>
                  <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} className="h-9 w-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.name ?? t("unnamed")}</p>
                    <p className="text-[11px] text-muted-foreground">
                      ID {c.guild_id} · {t("updated")} {fmtDate(c.points_updated_at, lang)}
                    </p>
                  </div>
                  <span className="text-sm text-gold">{c.points_status === "verified" && c.points != null ? c.points.toLocaleString() : "—"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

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

        <section className="glass-card p-5">
          <h2 className="text-lg">{t("fullRules")}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{rules || t("noRulesYet")}</p>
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
