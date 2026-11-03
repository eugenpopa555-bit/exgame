import { createFileRoute } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { Countdown } from "@/components/exg/Countdown";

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
  const { t } = useI18n();
  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <h1 className="text-center text-2xl">{t("clanRanking")}</h1>
        <EmptyState title={t("rankUnavailable")} hint={t("rankHint")} />
        <section className="glass-card space-y-4 p-5">
          <h2 className="text-lg text-gold">{t("activePrize")}</h2>
          <p className="text-sm text-muted-foreground">{t("prizeNotSet")}</p>
          <Countdown endsAt={null} />
          <p className="text-sm text-destructive">{t("botWarning")}</p>
        </section>
        <section>
          <h2 className="mb-3 text-lg">{t("winnersHistory")}</h2>
          <EmptyState title={t("noWinner")} />
        </section>
      </main>
    </>
  );
}
