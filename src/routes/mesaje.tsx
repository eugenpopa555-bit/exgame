import { createFileRoute } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { ChatPlaneIcon } from "@/components/exg/icons";

export const Route = createFileRoute("/mesaje")({
  head: () => ({
    meta: [
      { title: "Chatul clanului — EX GAMING" },
      { name: "description", content: "Chatul de grup privat al clanului tău, doar pentru membrii verificați." },
      { property: "og:title", content: "Chatul clanului — EX GAMING" },
      { property: "og:description", content: "Chatul de grup privat al clanului tău, doar pentru membrii verificați." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Messages,
});

function Messages() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader />
      <main className="flex min-h-[60dvh] flex-col px-4">
        <h1 className="mb-4 text-xl">{t("clanChat")}</h1>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <ChatPlaneIcon className="h-16 w-16 text-secondary" />
          <EmptyState title={t("chatLocked")} />
        </div>
        <div className="mt-6 flex items-center gap-2 opacity-50">
          <input disabled placeholder={t("writeMessage")} className="flex-1 rounded-full border border-border bg-card px-4 py-3 text-sm" />
          <button disabled className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground">
            ➤
          </button>
        </div>
      </main>
    </>
  );
}
