import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
import { listExPlayers } from "@/lib/players.functions";
import { useFfProfile } from "@/components/exg/FfProfile";
import { ClanProfileDialog } from "@/components/exg/ClanProfileDialog";
import { Button } from "@/components/ui/button";
import { clanEntryMode } from "@/lib/clan-rules";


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
  const { ready, userId, membership, ledClan, refresh } = useAuth();
  const [checkedUser, setCheckedUser] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !userId) return;
    let current = true;
    void refresh().then(() => { if (current) setCheckedUser(userId); }).catch(() => {});
    return () => { current = false; };
    // Refresh once per page entry/account, not whenever the auth value re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, userId]);
  const entryMode = clanEntryMode(ready && (!userId || checkedUser === userId), membership?.status, ledClan?.status);
  const ownClan = membership?.status === "active" || membership?.status === "pending"
    ? membership.clan : ledClan?.status !== "rejected" ? ledClan : null;
  const { data: clans, isLoading } = useRankedClans();
  const counts = useQuery({
    queryKey: ["clan-counts"],
    queryFn: async () => new Map(((await supabase.rpc("clan_member_counts")).data ?? []).map((r) => [r.clan_id, Number(r.members)])),
  });
  const { lang } = useI18n();
  const ru = lang === "ru";
  const [tab, setTab] = useState<"clans" | "players">("clans");
  const [selectedGuild, setSelectedGuild] = useState<string | null>(null);
  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <div role="tablist" className="flex items-baseline justify-center gap-8">
          {(["clans", "players"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`font-display text-2xl transition-colors ${tab === k ? "text-foreground" : "text-muted-foreground/60"}`}>
              {k === "clans" ? (ru ? "Кланы" : "Clanuri") : (ru ? "Игроки" : "Jucători")}
            </button>
          ))}
        </div>
        {tab === "players" ? <ExPlayers /> : <>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : !clans?.length ? (
          <EmptyState title={t("noClans")} />
        ) : (
          <ul className="glass-card divide-y divide-border">
            {clans.map((c) => (
              <li key={c.id}>
                <Button variant="ghost" aria-haspopup="dialog" className="flex h-auto w-full justify-start gap-3 whitespace-normal rounded-none px-4 py-3 text-left" onClick={() => setSelectedGuild(c.guild_id)}>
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
                </Button>
              </li>
            ))}
          </ul>
        )}
        <section className="space-y-3 py-3">
          {entryMode === "loading" ? <p className="text-sm text-muted-foreground">{t("loading")}</p> : entryMode === "clan" ? <>
            <h2 className="text-lg">{t("myClan")}</h2>
            {ownClan ? <Link to="/clan/$id" params={{ id: ownClan.id }} className="flex items-center gap-3 py-2">
              <StoredAvatar bucket="clan-logos" path={ownClan.logo_url} fallback={ownClan.name ?? "CL"} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{ownClan.name ?? ownClan.guild_id}</p>
                <p className="text-xs text-muted-foreground">ID {ownClan.guild_id} · {ownClan.region}</p>
                {membership?.status === "pending" && <p className="text-xs text-muted-foreground">{t("pendingJoin")}</p>}
              </div>
              <span className="text-muted-foreground">›</span>
            </Link> : <p className="text-sm text-muted-foreground">{membership?.status === "pending" ? t("pendingJoin") : t("alreadyInClan")}</p>}
          </> : <>
            <h2 className="text-lg">{t("createClan")}</h2>
            <CreateClan />
          </>}
        </section>
        </>}
      </main>
      {selectedGuild && <ClanProfileDialog key={selectedGuild} guildId={selectedGuild} onClose={() => setSelectedGuild(null)} />}
    </>
  );
}

function ExPlayers() {
  const { t, lang } = useI18n();
  const ru = lang === "ru";
  const { userId } = useAuth();
  const load = useServerFn(listExPlayers);
  const profile = useFfProfile();
  const q = useQuery({ queryKey: ["ex-players"], enabled: !!userId, queryFn: () => load(), staleTime: 60_000 });
  if (!userId) return <Link to="/auth" search={{ next: "/clanuri" }} className={`${btn} block text-center`}>{t("signInFirst")}</Link>;
  if (q.isLoading) return <p className="text-sm text-muted-foreground">{t("loading")}</p>;
  const players = q.data?.players ?? [];
  if (!players.length) return <EmptyState title={ru ? "Пока нет игроков" : "Încă nu sunt jucători"} />;
  return (
    <>
      <ul className="glass-card divide-y divide-border">
        {players.map((p) => (
          <li key={p.id}>
            <button className="flex w-full items-center gap-3 px-4 py-3 text-left"
              onClick={() => profile.open({ uid: p.uid, userId: p.id, region: p.region, nickname: p.nickname, level: p.level, avatar: p.avatar, clanName: p.clanName, registered: true })}>
              <StoredAvatar bucket="avatars" path={p.avatar} fallback={p.nickname ?? "EX"} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.nickname ?? "—"}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ru ? "Ур." : "Nv."} {p.level ?? "—"} · {p.clanName ?? (ru ? "Без клана" : "Fără clan")}
                </p>
              </div>
              <span className="text-muted-foreground">›</span>
            </button>
          </li>
        ))}
      </ul>
      {profile.node}
    </>
  );
}
