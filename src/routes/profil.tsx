import { createFileRoute } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { LangSwitch, PageHeader } from "@/components/exg/AppFrame";
import { GearIcon } from "@/components/exg/icons";

export const Route = createFileRoute("/profil")({
  head: () => ({
    meta: [
      { title: "Profilul meu — EX GAMING" },
      { name: "description", content: "Profilul tău EX GAMING: UID Free Fire, clan, setări și limbă." },
      { property: "og:title", content: "Profilul meu — EX GAMING" },
      { property: "og:description", content: "Profilul tău EX GAMING: UID Free Fire, clan, setări și limbă." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

function Profile() {
  const { t } = useI18n();
  const rows = [t("rules"), t("prizes"), t("winners"), t("privacy")];
  return (
    <>
      <PageHeader right={<GearIcon className="h-6 w-6 text-muted-foreground" />} />
      <main className="space-y-5 px-4">
        <section className="glass-card flex flex-col items-center p-6 text-center">
          <div className="grid h-24 w-24 place-items-center rounded-full border-2 border-primary bg-muted font-display text-2xl shadow-glow">EX</div>
          <h1 className="mt-3 text-xl">{t("guest")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("guestHint")}</p>
          <button disabled className="mt-4 rounded-full bg-primary/50 px-5 py-2 text-sm font-semibold text-primary-foreground">
            {t("signIn")} · {t("soon")}
          </button>
        </section>
        <section className="glass-card divide-y divide-border">
          <h2 className="px-5 py-3 text-base">{t("settings")}</h2>
          {rows.map((r) => (
            <div key={r} className="flex justify-between px-5 py-3.5 text-sm">
              {r} <span className="text-muted-foreground">›</span>
            </div>
          ))}
          <div className="flex items-center justify-between px-5 py-3 text-sm">
            {t("language")} <LangSwitch />
          </div>
        </section>
      </main>
    </>
  );
}
