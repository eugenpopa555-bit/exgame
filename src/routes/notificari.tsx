import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/data";
import { useNotifications } from "@/lib/notifications";
import { respondInvite } from "@/lib/exg.functions";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { btnGhost, btnSm } from "@/components/exg/ui";

export const Route = createFileRoute("/notificari")({
  head: () => ({
    meta: [
      { title: "Notificări — EX GAMING" },
      { name: "description", content: "Invitații în clan și răspunsuri la cereri pe EX GAMING." },
      { property: "og:title", content: "Notificări — EX GAMING" },
      { property: "og:description", content: "Invitații în clan și răspunsuri la cereri pe EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { t, lang } = useI18n();
  const { ready, userId, refresh } = useAuth();
  const { data, refetch, unread } = useNotifications();
  const respond = useServerFn(respondInvite);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !unread) return;
    const ids = (data ?? []).filter((n) => !n.read && n.type !== "clan_invite" && n.type !== "kw_challenge").map((n) => n.id);
    if (ids.length) supabase.from("notifications").update({ read: true }).in("id", ids).then(() => refetch());
  }, [userId, unread, data, refetch]);

  if (!ready) return <PageHeader />;
  if (!userId)
    return (
      <>
        <PageHeader />
        <main className="px-4">
          <Link to="/auth" search={{ next: "/notificari" }} className="glass-card block p-5 text-center text-primary">
            {t("signInFirst")}
          </Link>
        </main>
      </>
    );

  return (
    <>
      <PageHeader />
      <main className="space-y-4 px-4">
        <h1 className="text-2xl">{t("notificationsTitle")}</h1>
        {!data?.length ? (
          <EmptyState title={t("noNotifications")} />
        ) : (
          <ul className="space-y-2">
            {data.map((n) => {
              const text = t(
                ({ clan_invite: "nInvite", invite_accepted: "nAccepted", kw_challenge: "nKwChallenge", kw_accepted: "nKwAccepted", kw_rejected: "nKwRejected", kw_closed: "nKwClosed" } as const)[n.type as "clan_invite"] ?? "nRejected",
              );
              const pendingInvite = n.type === "clan_invite" && !n.read && n.request_id;
              return (
                <li key={n.id} className={`glass-card space-y-2 p-4 text-sm ${!n.read ? "border-primary/60" : ""}`}>
                  <p>
                    <b>{n.actor_name ?? "—"}</b> {text} <b className="text-primary">{n.clan_name ?? "—"}</b>
                  </p>
                  <p className="text-xs text-muted-foreground">{fmtDate(n.created_at, lang)}</p>
                  {n.war_id && (
                    <Link to="/kw/$id" params={{ id: n.war_id }} className={btnSm + " inline-block"}>
                      {t("kwOpenChat")} ›
                    </Link>
                  )}
                  {pendingInvite && (
                    <div className="flex gap-2">
                      {[true, false].map((accept) => (
                        <button
                          key={String(accept)}
                          className={accept ? btnSm : btnGhost}
                          disabled={busy === n.id}
                          onClick={async () => {
                            setBusy(n.id);
                            try {
                              const r = await respond({ data: { requestId: n.request_id!, accept } });
                              if (!r.ok) toast.error(r.error === "not_in_clan" ? t("notInFfClan") : r.error === "unavailable" ? t("clanCheckDown") : r.error === "already_in_clan" ? t("alreadyInClan") : t("error"));
                              else {
                                toast.success(t("saved"));
                                await refresh();
                              }
                              await refetch();
                            } finally {
                              setBusy(null);
                            }
                          }}
                        >
                          {accept ? t("accept") : t("reject")}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
