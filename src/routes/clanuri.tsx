import { createFileRoute } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";

export const Route = createFileRoute("/clanuri")({
  head: () => ({
    meta: [
      { title: "Clanuri aprobate — EX GAMING" },
      { name: "description", content: "Lista clanurilor Free Fire aprobate și înregistrarea clanului tău." },
      { property: "og:title", content: "Clanuri aprobate — EX GAMING" },
      { property: "og:description", content: "Lista clanurilor Free Fire aprobate și înregistrarea clanului tău." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Clans,
});

function Clans() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <h1 className="text-2xl">{t("approvedClans")}</h1>
        <EmptyState title={t("noClans")} />
        <section className="glass-card space-y-3 p-5">
          <h2 className="text-lg">{t("applyLeader")}</h2>
          <p className="text-sm text-muted-foreground">{t("applyHint")}</p>
          <div className="grid grid-cols-3 gap-2">
            <input disabled placeholder="Region" className="rounded-lg border border-border bg-muted px-3 py-2 text-sm" />
            <input disabled placeholder="Guild ID" className="col-span-2 rounded-lg border border-border bg-muted px-3 py-2 text-sm" />
          </div>
          <button disabled className="w-full rounded-full bg-primary/50 py-2.5 text-sm font-semibold text-primary-foreground">
            {t("soon")}
          </button>
        </section>
      </main>
    </>
  );
}
