import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { inviteInfo, joinInvite } from "@/lib/exg.functions";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { btn } from "@/components/exg/ui";
import { Button } from '@/components/ui/button';

export const Route = createFileRoute("/invite/$token")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Invitație în clan — EX GAMING" },
      { name: "description", content: "Ai fost invitat într-un clan Free Fire pe EX GAMING." },
      { property: "og:title", content: "Invitație în clan — EX GAMING" },
      { property: "og:description", content: "Ai fost invitat într-un clan Free Fire pe EX GAMING." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Invite,
});

function Invite() {
  const { token } = Route.useParams();
  const { t, lang } = useI18n();
  const { ready, userId, profile, refresh } = useAuth();
  const navigate = useNavigate();
  const info = useServerFn(inviteInfo);
  const join = useServerFn(joinInvite);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["invite", token, userId], enabled: !!userId, queryFn: () => info({ data: { token } }) });

  return (
    <>
      <PageHeader />
      <main className="space-y-4 px-4">
        {!ready ? null : !userId ? (
          <section className="glass-card space-y-3 p-5 text-center">
            <p>{t("signInFirst")}</p>
            <Link to="/auth" search={{ next: `/invite/${token}` }} className={`${btn} block`}>
              {t("signIn")}
            </Link>
          </section>
        ) : q.isLoading ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : q.isError ? (
          <section role="alert" className="space-y-3 py-5"><p>{lang === 'ru' ? 'Приглашение временно недоступно.' : 'Invitația nu poate fi verificată momentan.'}</p><Button disabled={q.isFetching} onClick={() => void q.refetch()}>{lang === 'ru' ? 'Повторить' : 'Reîncearcă'}</Button></section>
        ) : !q.data?.valid ? (
          <EmptyState title={t("inviteInvalid")} />
        ) : (
          <section className="glass-card flex flex-col items-center gap-3 p-6 text-center">
            <StoredAvatar bucket="clan-logos" path={q.data.clan.logo_url} fallback={q.data.clan.name ?? "CL"} className="h-20 w-20" />
            <h1 className="text-xl">{q.data.clan.name ?? t("unnamed")}</h1>
            <p className="text-sm text-muted-foreground">Guild ID {q.data.clan.guild_id}</p>
            {!profile?.ff_uid ? (
              <Link to="/profil" className="text-sm text-secondary">
                {t("linkFirst")}
              </Link>
            ) : (
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await join({ data: { token } });
                    if (!r.ok) toast.error(r.error === "not_in_clan" ? t("notInFfClan") : r.error === "unavailable" ? t("clanCheckDown") : r.error === "link_uid_first" ? t("linkFirst") : t("inviteInvalid"));
                    else {
                      toast.success(t("ffVerified"));
                      await refresh();
                      navigate({ to: "/mesaje" });
                    }
                  } catch { toast.error(t('error')); } finally {
                    setBusy(false);
                  }
                }}
              >
                {t("check")}
              </Button>
            )}
          </section>
        )}
      </main>
    </>
  );
}
