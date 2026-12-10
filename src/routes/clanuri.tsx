import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { useRankedClans } from "@/lib/data";
import { createOwnClan } from "@/lib/exg.functions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState, PageHeader } from "@/components/exg/AppFrame";
import { StoredAvatar } from "@/components/exg/Img";
import { btn, field } from "@/components/exg/ui";
import { clanMemberCounts, listExPlayers, playerSearchMeta, type SearchMeta } from "@/lib/players.functions";
import { PlayerGameRow } from "@/components/exg/PlayerGameRow";
import { useFfProfile } from "@/components/exg/FfProfile";
import { ClanProfileDialog } from "@/components/exg/ClanProfileDialog";
import { Button } from "@/components/ui/button";
import { OwnClan } from "@/components/exg/OwnClan";
import { ClanMembers } from "@/components/exg/ClanMembers";
import { X } from "lucide-react";
import { ReadFailure } from '@/components/exg/ReadFailure';


export const Route = createFileRoute("/clanuri")({
  staticData: { sitemap: false },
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
  const clansQuery = useRankedClans();
  const { data: clans, isLoading } = clansQuery;
  const { userId, refresh } = useAuth();
  const queryClient = useQueryClient();
  const loadCounts = useServerFn(clanMemberCounts);
  const refreshing = useRef(false);
  const counts = useQuery({
    queryKey: ["clan-counts", userId],
    enabled: !!userId,
    queryFn: () => loadCounts({ data: { refresh: false } }),
    staleTime: 60_000,
  });
  useEffect(() => {
    if (!userId || !counts.data?.needsRefresh || refreshing.current) return;
    refreshing.current = true;
    let live = true;
    void (async () => {
      for (let batch = 0; batch < 8 && live; batch++) {
        const result = await loadCounts({ data: { refresh: true } });
        if (!live) return;
        queryClient.setQueryData(["clan-counts", userId], result);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["clan-players"] }),
          queryClient.invalidateQueries({ queryKey: ["clans-ranked"] }),
          queryClient.invalidateQueries({ queryKey: ["ex-players"] }),
          queryClient.invalidateQueries({ queryKey: ["my-current-game-clan"] }),
        ]);
        await refresh();
        if (!result.needsRefresh) break;
      }
    })().catch(() => { /* Keep last verified data during provider failure. */ }).finally(() => { refreshing.current = false; });
    return () => { live = false; };
  }, [userId, counts.data?.needsRefresh, loadCounts, queryClient]);
  const { lang } = useI18n();
  const ru = lang === "ru";
  const [tab, setTab] = useState<"clans" | "players">("clans");
  const [selectedGuild, setSelectedGuild] = useState<string | null>(null);
  const [membersClan, setMembersClan] = useState<{ id: string; name: string | null } | null>(null);
  return (
    <>
      <PageHeader />
      <main className="space-y-6 px-4">
        <div role="tablist" className="flex items-baseline justify-center gap-8">
          {(["clans", "players"] as const).map((k) => (
            <Button variant="ghost" key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`font-display text-2xl transition-colors ${tab === k ? "text-foreground" : "text-muted-foreground/60"}`}>
              {k === "clans" ? (ru ? "Кланы" : "Clanuri") : (ru ? "Игроки" : "Jucători")}
            </Button>
          ))}
        </div>
        {tab === "players" ? <ExPlayers /> : <>
        {(clansQuery.isError || counts.isError) && <ReadFailure onRetry={() => Promise.all([clansQuery.refetch(), counts.refetch()])}/>}
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : !clans?.length ? (
          clansQuery.isError ? null : <EmptyState title={t("noClans")} />
        ) : (
          <ul className="soft-dim space-y-2">
            {clans.map((c) => (
              <li key={c.id} className="ff-search-result">
                <div className="ff-search-game-row">
                  <button aria-haspopup="dialog" className="ff-search-profile" onClick={() => setSelectedGuild(c.guild_id)}>
                    <span className="ff-search-avatar">
                      <StoredAvatar bucket="clan-logos" path={c.logo_url} fallback={(c.name ?? "CL").slice(0, 2).toUpperCase()} className="ff-search-avatar-image" />
                    </span>
                    <span className="ff-search-copy">
                      <b className="ff-search-name">{c.name ?? t("unnamed")}</b>
                      {c.slogan && <span className="truncate text-xs italic text-muted-foreground">“{c.slogan}”</span>}
                      <span className="ff-search-details">
                        <span className="ff-search-clan">ID {c.guild_id}</span>
                        <span className="ff-search-level">{c.region}</span>
                      </span>
                    </span>
                  </button>
                </div>
                <div className="ff-search-extras">
                  <span className="ff-search-mutual">👥 {counts.data?.counts[c.id] ?? "—"} {ru ? "в EX GAMING" : "în EX GAMING"}</span>
                  <Button variant="ghost" className="ff-search-online h-auto rounded-none px-1 py-1 text-xs" aria-label={`${ru ? "Участники" : "Membrii"} ${c.name ?? c.guild_id}`} onClick={() => setMembersClan(c)}>{ru ? "Открыть ›" : "Deschide ›"}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <OwnClan empty={<section className="space-y-3 py-3"><h2 className="text-lg">{t("createClan")}</h2><CreateClan /></section>} />
        </>}
      </main>
      {selectedGuild && <ClanProfileDialog key={selectedGuild} guildId={selectedGuild} onClose={() => setSelectedGuild(null)} />}
      {membersClan && <div role="dialog" aria-modal="true" aria-label={membersClan.name ?? t("unnamed")} className="theme-dark fixed inset-0 z-[60] flex flex-col bg-background">
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <h2 className="min-w-0 flex-1 truncate text-xl text-gold">{membersClan.name ?? t("unnamed")}</h2>
          <Button variant="outline" size="icon" aria-label={lang === "ru" ? "Закрыть" : "Închide"} className="h-11 w-11 shrink-0 rounded-full border-primary" onClick={() => setMembersClan(null)}><X className="h-6 w-6" /></Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 [-webkit-overflow-scrolling:touch]">
          <ClanMembers key={membersClan.id} clanId={membersClan.id} clanName={membersClan.name} />
        </div>
      </div>}
    </>
  );
}

function ExPlayers() {
  const { t, lang } = useI18n();
  const ru = lang === "ru";
  const { userId } = useAuth();
  const load = useServerFn(listExPlayers);
  const profile = useFfProfile();
  const q = useQuery({ queryKey: ["ex-players", userId], enabled: !!userId, queryFn: () => load(), staleTime: 60_000 });
  const fetchMeta = useServerFn(playerSearchMeta);
  const [meta, setMeta] = useState<Record<string, SearchMeta>>({});
  const ids = (q.data?.players ?? []).map((p) => p.id).filter(Boolean).join(",");
  useEffect(() => {
    if (!ids) return;
    let live = true;
    (async () => {
      const all = ids.split(",");
      for (let i = 0; i < all.length && live; i += 10) {
        try { const r = await fetchMeta({ data: { ids: all.slice(i, i + 10) } }); if (live) setMeta((cur) => ({ ...cur, ...r.meta })); } catch { /* optional extras */ }
      }
    })();
    return () => { live = false; };
  }, [ids]);
  if (!userId) return <Link to="/auth" search={{ next: "/clanuri" }} className={`${btn} block text-center`}>{t("signInFirst")}</Link>;
  if (q.isLoading) return <p className="text-sm text-muted-foreground">{t("loading")}</p>;
  const players = q.data?.players ?? [];
  if (!players.length) return q.isError ? <ReadFailure onRetry={() => q.refetch()}/> : <EmptyState title={ru ? "Пока нет игроков" : "Încă nu sunt jucători"} />;
  return (
    <>
      <ul className="soft-dim space-y-2">
        {players.map((p) => (
          <PlayerGameRow key={p.id} p={p} meta={p.id ? meta[p.id] : undefined}
            onMeta={(m) => { const id = p.id; if (id) setMeta((cur) => ({ ...cur, [id]: m })); }}
            onOpen={(x) => profile.open({ uid: x.uid, userId: x.id, region: x.region, nickname: x.nickname, level: x.level, avatar: x.avatar, clanName: x.clanName, registered: true })} />
        ))}
      </ul>
      {profile.node}
    </>
  );
}
