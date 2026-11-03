import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useRankedClans } from "@/lib/data";
import { createOwnClan } from "@/lib/exg.functions";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { btn, field } from "@/components/exg/ui";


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

function CreateClan() {
  const { t } = useI18n();
  const { userId, ledClan, membership, refresh } = useAuth();
  const create = useServerFn(createOwnClan);
  const [name, setName] = useState("");
  const [guildId, setGuildId] = useState("");
  const [busy, setBusy] = useState(false);
  if (!userId)
    return (
      <Link to="/auth" search={{ next: "/clanuri" }} className={`${btn} block text-center`}>
        {t("signInFirst")}
      </Link>
    );
  if (ledClan && ledClan.status !== "rejected")
    return (
      <Link to="/clan/$id" params={{ id: ledClan.id }} className="block text-sm text-secondary">
        {ledClan.name ?? ledClan.guild_id} ›
      </Link>
    );
  if (membership?.status === "active") return <p className="text-sm text-muted-foreground">{t("alreadyInClan")}</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const r = await create({ data: { name, guildId } });
          if (!r.ok) toast.error(r.error === "clan_exists" ? t("clanExists") : t("error"));
          else {
            toast.success(t("saved"));
            await refresh();
          }
        } catch {
          toast.error(t("error"));
        } finally {
          setBusy(false);
        }
      }}
    >
      <input className={field} required minLength={2} maxLength={40} placeholder={t("clanName")} value={name} onChange={(e) => setName(e.target.value)} />
      <input className={field} inputMode="numeric" placeholder={t("gameClanId")} value={guildId} onChange={(e) => setGuildId(e.target.value.replace(/\D/g, ""))} />
      <button className={btn} disabled={busy}>{busy ? t("loading") : t("createClan")}</button>
    </form>
  );
}

function Clans() {
  const { t } = useI18n();
  const { data: clans, isLoading } = useRankedClans();
  const counts = useQuery({
    queryKey: ["clan-counts"],
    queryFn: async () => new Map(((await supabase.rpc("clan_member_counts")).data ?? []).map((r) => [r.clan_id, Number(r.members)])),
  });
  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <h1 className="text-2xl">{t("approvedClans")}</h1>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : !clans?.length ? (
          <EmptyState title={t("noClans")} />
        ) : (
          <ul className="glass-card divide-y divide-border">
            {clans.map((c) => (
              <li key={c.id}>
                <Link to="/clan/$id" params={{ id: c.id }} className="flex items-center gap-3 px-4 py-3">
                  <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={c.name ?? "CL"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.name ?? t("unnamed")}</p>
                    {c.slogan && <p className="truncate text-xs italic text-muted-foreground">“{c.slogan}”</p>}
                    <p className="text-xs text-muted-foreground">
                      ID {c.guild_id} · {c.region}
                    </p>
                  </div>
                  <span className="rounded-full border border-primary/50 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                    👥 {counts.data?.get(c.id) ?? 0}
                  </span>
                  <div className="hidden">
                  </div>
                  <span className="text-muted-foreground">›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <section className="glass-card space-y-3 p-5">
          <h2 className="text-lg">{t("createClan")}</h2>
          <CreateClan />
        </section>
      </main>
    </>
  );
}
