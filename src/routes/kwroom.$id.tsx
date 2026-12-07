import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { inviteToKwRoom, kwRoomCandidates, moveKwSeat, reportKwResult, sendKwMessage, setKwReady, KW_MAX_SPECTATORS } from "@/lib/exg.functions";
import { rosterOf, type KwPlayer } from "@/components/exg/KwRoster";
import { useFfProfile } from "@/components/exg/FfProfile";
import { StoredAvatar } from "@/components/exg/Img";
import kwRoom from "@/assets/kw-room.jpg";
import { NewYearGarland } from "@/components/exg/NewYearDecor";
import { Button } from '@/components/ui/button';
import { readKwRoom, readKwRoomAccess, readKwSpectators } from '@/lib/kw-room-data';
import { ReadFailure } from '@/components/exg/ReadFailure';

export const Route = createFileRoute("/kwroom/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Camera KW — EX GAMING" },
      { name: "description", content: "Camera KW: echipele, regulile, chatul și startul meciului între două clanuri." },
      { property: "og:title", content: "Camera KW — EX GAMING" },
      { property: "og:description", content: "Camera KW: echipele, regulile, chatul și startul meciului între două clanuri." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: KwRoomPage,
});

type KwMsg = Database["public"]["Tables"]["kw_messages"]["Row"];

function useLandscape() {
  const [land, setLand] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: landscape)");
    const on = () => setLand(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return land;
}

function KwRoomPage() {
  const { id } = Route.useParams();
  const { t } = useI18n();
  const land = useLandscape();
  if (land === null) return <div className="fixed inset-0 z-[60] bg-background" />;
  if (!land) return <RotateGate />;
  return <Room id={id} t={t} />;
}

function RotateGate() {
  const { t } = useI18n();
  const tryRotate = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      await (screen.orientation as any)?.lock?.("landscape");
    } catch {
      /* iOS: user must rotate manually */
    }
  };
  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-background p-8 text-center">
      <div className="kw-rotate-phone" aria-hidden>
        <div className="kw-rotate-screen">KW</div>
      </div>
      <div>
        <h1 className="font-display text-xl uppercase text-glow">{t("kwRotateTitle")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("kwRotateHint")}</p>
      </div>
      <button onClick={tryRotate} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow">🔄 {t("kwRotateBtn")}</button>
      <Link to="/" className="text-sm text-secondary">‹ {t("home")}</Link>
    </div>
  );
}

function Room({ id, t }: { id: string; t: (k: any) => string }) {
  const { userId, profile, ledClan, membership } = useAuth();
  const { lang } = useI18n();
  const qc = useQueryClient();
  const ready = useServerFn(setKwReady);
  const report = useServerFn(reportKwResult);
  const ffp = useFfProfile({ landscape: true });
  const [chat, setChat] = useState(false);
  const [ask, setAsk] = useState<null | "ready" | "result">(null);
  const [busy, setBusy] = useState(false);
  const [specOpen, setSpecOpen] = useState(false);
  const [invite, setInvite] = useState(false);
  const move = useServerFn(moveKwSeat);

  const war = useQuery({
    queryKey: ["kwroom", id, userId],
    enabled: !!userId,
    queryFn: () => readKwRoom(id),
  });
  useEffect(() => {
    const ch = supabase
      .channel(`kwroom-${id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "clan_wars", filter: `id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ["kwroom", id] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "kw_participants", filter: `war_id=eq.${id}` }, () => qc.invalidateQueries({ queryKey: ["kwparts", id] }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, qc]);

  const access = useQuery({
    queryKey: ["kwaccess", id, userId],
    enabled: !!userId,
    queryFn: () => readKwRoomAccess(id, userId),
  });
  const parts = useQuery({
    queryKey: ["kwparts", id, userId],
    enabled: access.data === true,
    queryFn: () => readKwSpectators(id),
  });
  const w = war.data;
  const isLeader = ledClan?.status === "approved";
  const myClanId = isLeader ? ledClan?.id : membership?.status === "active" ? membership.clan_id : null;
  const side = w && myClanId ? (w.from_clan_id === myClanId ? "from" : w.to_clan_id === myClanId ? "to" : null) : null;

  const readFailed = war.isError || access.isError || parts.isError;
  if ((war.isError && !w) || (access.isError && access.data === undefined)) return <main role="alert" className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-background p-5 text-center"><p>{lang === 'ru' ? 'Комната временно недоступна. Попробуй ещё раз.' : 'Camera nu poate fi încărcată momentan. Reîncearcă.'}</p><Button disabled={war.isFetching || access.isFetching || parts.isFetching} onClick={() => void Promise.all([war.refetch(), access.refetch(), parts.refetch()])}>{lang === 'ru' ? 'Повторить' : 'Reîncearcă'}</Button><Link to="/" className="text-secondary">‹ {t('home')}</Link></main>;
  if (war.isLoading || access.isLoading) return <div className="fixed inset-0 z-[60] grid place-items-center bg-background"><p>{t('loading')}</p></div>;
  if (!w || !side || !access.data || !["active", "open", "pending", "awaiting_leader"].includes(w.status))
    return (
      <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-background text-sm text-muted-foreground">
        <p>{w && (!side || !access.data) ? t("kwNoAccess") : t("kwClosed")}</p>
        <Link to="/" className="text-secondary">‹ {t("home")}</Link>
      </div>
    );

  const mine = side === "from" ? { clan: w.from, players: rosterOf(w.roster), ready: w.from_ready, result: w.from_result } : { clan: w.to, players: rosterOf(w.to_roster), ready: w.to_ready, result: w.to_result };
  const them = side === "from" ? { clan: w.to, players: rosterOf(w.to_roster), ready: w.to_ready, result: w.to_result } : { clan: w.from, players: rosterOf(w.roster), ready: w.from_ready, result: w.from_result };
  const size = Number(String(w.format).split("v")[0]) || 4;
  const live = w.status === "active";
  const bothReady = live && mine.ready && them.ready;
  const total = mine.players.length + them.players.length;

  const run = async (fn: () => Promise<{ ok: boolean }>) => {
    if (readFailed) return;
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) toast.error(t("error"));
      setAsk(null);
      await war.refetch();
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const startLabel = !live ? t("kwWaitOpponent") : !bothReady ? (mine.ready ? t("kwWaitReady") : t("kwStart")) : mine.result ? t("kwResultSent") : t("kwFinished");
  const startDisabled = readFailed || !live || !isLeader || busy || (mine.ready && !bothReady) || !!mine.result;
  const onStart = () => setAsk(bothReady ? "result" : "ready");

  const myUid = profile?.ff_uid ?? null;
  const spectators = parts.data ?? [];
  const amSpectator = spectators.some((p) => p.user_id === userId);
  const canMove = !readFailed && !bothReady;
  const moveTo = async (to: "player" | "spectator") => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await move({ data: { warId: id, to } });
      if (!r.ok) toast.error(r.error === "full" ? t("kwSeatFull") : t("error"));
      await Promise.all([war.refetch(), parts.refetch()]);
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const Team = ({ n, team, accent, own }: { n: number; team: typeof mine; accent: string; own: boolean }) => (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px]">
        <span className={`truncate font-semibold ${accent}`}>{team.clan?.name ?? "?"}</span>
        <span className={`ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${team.ready ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{team.ready ? `✓ ${t("kwReady")}` : t("kwNotReady")}</span>
      </div>
      <div className="flex">
        <div className="kw-room-num">{n}</div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {Array.from({ length: size }).map((_, i) => {
            const p: KwPlayer | undefined = team.players[i];
            return p ? (
              <button key={i} onClick={() => ffp.open({ uid: p.uid, region: p.region, nickname: p.nickname, level: p.level, clanName: p.clanName })} className={`kw-room-slot kw-room-slot-filled ${own ? "kw-room-slot-mine" : ""}`}>
                <span className="truncate">{p.nickname}</span>
                {p.uid === myUid && canMove ? <span role="button" aria-label={t("kwToSpectators")} onClick={(e) => { e.stopPropagation(); void moveTo("spectator"); }} className="ml-auto shrink-0 rounded-sm bg-background/40 px-1 text-[10px]">👁</span> : p.level ? <span className="ml-auto shrink-0 text-[10px] opacity-80">Lv.{p.level}</span> : null}
              </button>
            ) : own && canMove && !team.players.some((x) => x.uid === myUid) && (side === "from" || live) ? (
              <button key={i} disabled={busy} onClick={() => moveTo("player")} className="kw-room-slot kw-room-slot-free">+ {t("kwTakeSeat")}</button>
            ) : (
              <div key={i} className="kw-room-slot" />
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="kw-room fixed inset-0 z-[60] flex flex-col overflow-hidden text-foreground">
      {readFailed && <ReadFailure busy={war.isFetching || access.isFetching || parts.isFetching} onRetry={() => Promise.all([war.refetch(), access.refetch(), parts.refetch()])}/>}
      {/* Top bar */}
      <header className="winter-garland-header relative flex shrink-0 items-center gap-3 px-[max(0.75rem,env(safe-area-inset-left))] pt-[max(0.25rem,env(safe-area-inset-top))]">
        <NewYearGarland />
        <div className="kw-room-me flex min-w-0 items-center gap-2 pr-6">
          <StoredAvatar bucket="avatars" path={profile?.avatar_url ?? null} fallback={profile?.ff_nickname ?? "EX"} className="h-9 w-9 shrink-0 rounded-sm" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[11px] text-gold">{mine.clan?.name ?? ""}</p>
            <p className="truncate text-xs font-semibold">{profile?.ff_nickname ?? "—"}</p>
          </div>
          {profile?.ff_level ? <span className="shrink-0 rounded bg-background/60 px-1.5 text-[10px]">Lv.{profile.ff_level}</span> : null}
        </div>
        <div className="ml-auto flex items-center gap-2 pr-[max(0.75rem,env(safe-area-inset-right))]">
          <p className="font-display text-base uppercase tracking-wide">{t("kwRoomTitle")} <sup className="text-[10px] text-secondary">{w.format}</sup></p>
          <Link to="/" aria-label={t("home")} className="kw-room-iconbtn">⌂</Link>
          <Link to="/kw/$id" params={{ id }} aria-label={t("back")} className="kw-room-iconbtn">✕</Link>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-3 px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2">
        {/* Left: KW card + rules + chat bar */}
        <aside className="flex w-[34%] min-w-0 flex-col gap-2">
          <div className="kw-room-panel flex min-h-0 flex-1 flex-col p-2.5">
            <p className="mb-1.5 truncate font-display text-sm">ID {mine.clan?.guild_id ?? "—"}</p>
            <img src={kwRoom} alt="KW" width={1088} height={608} className="aspect-[16/8] w-full shrink-0 rounded-sm border border-primary/40 object-cover" />
            <p className="mt-2 text-xs font-semibold uppercase text-gold">{t("kwRulesLabel")} · {w.format}</p>
            <p className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap text-xs text-muted-foreground">{w.rules}</p>
          </div>
          <button onClick={() => setChat(true)} className="kw-room-panel flex shrink-0 items-center gap-3 px-3 py-2 text-left text-xs">
            <span className="text-lg">💬</span>
            <span className="truncate text-muted-foreground">{t("kwReply")}</span>
          </button>
        </aside>

        {/* Center/right: teams + start */}
        <section className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="kw-room-panel flex min-h-0 flex-1 flex-col p-2.5">
            <div className="mb-2 flex items-center gap-3 border-b border-border/60 pb-1.5 text-xs">
              <span className="font-semibold">👥 {total}/{size * 2}</span>
              <span className="truncate text-muted-foreground">
                {mine.result && them.result
                  ? mine.result !== them.result
                    ? `${t("kwFinal")}: ${mine.result === "win" ? t("kwWon") : t("kwLost")}`
                    : t("kwDisputed")
                  : !live
                    ? t("kwWaitOpponent")
                    : bothReady
                    ? t("kwInGame")
                    : t("kwWaitingTeams")}
              </span>
            </div>
            <div className="flex shrink-0 gap-3">
              <Team n={1} team={them} accent="text-secondary" own={false} />
              <Team n={2} team={mine} accent="text-primary" own />
            </div>
            <div className="relative mt-2 min-h-0 flex-1">
              <button onClick={() => setSpecOpen((v) => !v)} className="kw-room-spec-tab">
                {t("kwSpectators")} <span className="ml-2">({spectators.length}/{KW_MAX_SPECTATORS})</span> <span className="ml-1">{specOpen ? "▼" : "▲"}</span>
              </button>
              {specOpen && (
                <div className="no-scrollbar mt-1 grid max-h-full grid-cols-3 gap-1 overflow-y-auto">
                  {spectators.map((s) => (
                    <div key={s.user_id} className={`kw-room-slot kw-room-slot-filled ${s.clan_id === myClanId ? "kw-room-slot-mine" : ""}`}><span className="truncate">{s.nickname ?? "—"}</span></div>
                  ))}
                  {!amSpectator && canMove && (
                    <button disabled={busy} onClick={() => moveTo("spectator")} className="kw-room-slot kw-room-slot-free">👁 {t("kwToSpectators")}</button>
                  )}
                  {Array.from({ length: Math.max(0, 9 - spectators.length - 1) }).map((_, i) => <div key={`e${i}`} className="kw-room-slot" />)}
                </div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            {isLeader ? (
              <button onClick={() => setInvite(true)} className="kw-room-invite">
                <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 shrink-0"><path d="M5 2v20" stroke="currentColor" strokeWidth="2.2" /><path d="M6 3c4-2 7 2 13 0l-3 5 4 5c-6 2-9-2-14 0z" fill="currentColor" /><path d="M2 18h6M5 15v6" stroke="currentColor" strokeWidth="2.4" /></svg>
                {t("kwInviteFriends")}
              </button>
            ) : (
              <p className="text-[11px] text-muted-foreground">{t("kwLeaderStart")}</p>
            )}
            <button disabled={startDisabled} onClick={onStart} className="kw-room-start">
              {startLabel}
            </button>
          </div>
        </section>
      </div>

      {chat && <ChatDrawer live={live} warId={id} myClanId={myClanId!} otherName={them.clan?.name ?? null} onClose={() => setChat(false)} userId={userId} t={t} />}

      {ask && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-background/70 p-4 backdrop-blur-sm" onClick={() => !busy && setAsk(null)}>
          <div className="kw-room-panel w-[320px] max-w-full space-y-3 p-4 text-center" onClick={(e) => e.stopPropagation()}>
            {ask === "ready" ? (
              <>
                <p className="font-display text-base">{t("kwReadyQ")}</p>
                <p className="text-xs text-muted-foreground">{t("kwReadyHint")}</p>
                <div className="flex gap-2">
                  <button disabled={busy} onClick={() => setAsk(null)} className="flex-1 rounded border border-border py-2 text-sm">{t("cancel")}</button>
                  <button disabled={busy} onClick={() => run(() => ready({ data: { warId: id } }))} className="flex-1 rounded bg-primary py-2 text-sm font-semibold text-primary-foreground">✓ {t("kwImReady")}</button>
                </div>
              </>
            ) : (
              <>
                <p className="font-display text-base">{t("kwResultQ")}</p>
                <div className="flex gap-2">
                  <button disabled={busy} onClick={() => run(() => report({ data: { warId: id, result: "win" } }))} className="flex-1 rounded bg-primary py-2.5 text-sm font-semibold text-primary-foreground">🏆 {t("kwWon")}</button>
                  <button disabled={busy} onClick={() => run(() => report({ data: { warId: id, result: "loss" } }))} className="flex-1 rounded border border-destructive py-2.5 text-sm font-semibold text-destructive">✕ {t("kwLost")}</button>
                </div>
                <button disabled={busy} onClick={() => setAsk(null)} className="text-xs text-muted-foreground">{t("cancel")}</button>
              </>
            )}
          </div>
        </div>
      )}
      {invite && <InvitePanel warId={id} onClose={() => setInvite(false)} t={t} />}
      {ffp.node}
    </div>
  );
}

function InvitePanel({ warId, onClose, t }: { warId: string; onClose: () => void; t: (k: any) => string }) {
  const list = useServerFn(kwRoomCandidates);
  const inv = useServerFn(inviteToKwRoom);
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["kwcand", warId], queryFn: () => list({ data: { warId } }) });
  const players = q.data?.players ?? [];
  const send = async (userId: string, role: "player" | "spectator") => {
    setBusy(userId);
    try {
      const r = await inv({ data: { warId, userId, role } });
      r.ok ? toast.success(t("kwInviteSent")) : toast.error(r.error === "full" ? t("kwSeatFull") : t("error"));
      await q.refetch();
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <div className="absolute inset-0 z-10 bg-background/40" onClick={onClose} />
      <div className="kw-room-invite-panel absolute inset-y-0 right-0 z-20 flex w-[min(44%,380px)] flex-col pr-[env(safe-area-inset-right)]">
        <div className="flex shrink-0 items-center gap-2 border-b border-gold/40 px-3 py-2">
          <span className="rounded-sm bg-foreground px-3 py-1 font-display text-sm text-background">👤 {t("kwClanFriends")}</span>
          <button onClick={() => q.refetch()} aria-label="refresh" className="kw-room-iconbtn !h-7 !w-7 !text-sm">⟳</button>
          <button onClick={onClose} aria-label={t("close")} className="ml-auto text-gold">›</button>
        </div>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {q.isLoading && <p className="pt-4 text-center text-xs text-muted-foreground">…</p>}
          {!q.isLoading && players.length === 0 && <p className="pt-4 text-center text-xs text-muted-foreground">{t("kwNoClanmates")}</p>}
          {players.map((p) => {
            const state = p.inRoster ? t("kwInTeam") : p.status === "accepted" ? (p.role === "player" ? t("kwInTeam") : t("kwSpectating")) : p.status === "invited" ? t("kwInvited") : t("kwInClan");
            const locked = p.inRoster || p.status === "accepted" || busy === p.userId;
            return (
              <div key={p.userId} className="flex items-center gap-2">
                <div className="kw-room-friend flex min-w-0 flex-1 items-center gap-2">
                  <StoredAvatar bucket="avatars" path={p.avatar} fallback={p.nickname ?? "EX"} className="h-10 w-10 shrink-0 rounded-sm" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-sm font-semibold">{p.nickname ?? p.uid}</p>
                    <p className={`truncate text-[11px] ${p.status === "invited" ? "text-gold" : "text-secondary"}`}>{state}{p.level ? ` · Lv.${p.level}` : ""}</p>
                  </div>
                </div>
                <button disabled={locked} onClick={() => send(p.userId, "player")} aria-label={t("kwInviteAsPlayer")} title={t("kwInviteAsPlayer")} className="kw-room-iconbtn disabled:opacity-40">＋</button>
                <button disabled={locked} onClick={() => send(p.userId, "spectator")} aria-label={t("kwInviteAsSpectator")} title={t("kwInviteAsSpectator")} className="kw-room-iconbtn disabled:opacity-40">👁</button>
              </div>
            );
          })}
        </div>
        <p className="shrink-0 border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground">＋ {t("kwInviteAsPlayer")} · 👁 {t("kwInviteAsSpectator")}</p>
      </div>
    </>
  );
}

function ChatDrawer({ live, warId, myClanId, otherName, onClose, userId, t }: { live: boolean; warId: string; myClanId: string; otherName: string | null; onClose: () => void; userId: string | null; t: (k: any) => string }) {
  const send = useServerFn(sendKwMessage);
  const [msgs, setMsgs] = useState<KwMsg[]>([]);
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    supabase.from("kw_messages").select("*").eq("war_id", warId).order("created_at").limit(300).then(({ data }) => alive && setMsgs(data ?? []));
    const ch = supabase
      .channel(`kwroomchat-${warId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "kw_messages", filter: `war_id=eq.${warId}` }, (p) => {
        const m = p.new as KwMsg;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      })
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [warId]);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [msgs]);
  return (
    <>
      <div className="absolute inset-0 z-10 bg-background/40" onClick={onClose} />
      <div className="kw-room-chat absolute inset-y-0 left-0 z-20 flex w-[47%] flex-col pl-[env(safe-area-inset-left)]">
        <div className="flex shrink-0 items-center border-b border-gold/40 px-3 py-2">
          <span className="rounded-sm bg-foreground px-3 py-1 font-display text-sm text-background">{t("kwRoomTitle")}</span>
          <span className="ml-3 truncate text-xs text-muted-foreground">VS {otherName ?? "?"}</span>
          <button onClick={onClose} aria-label={t("close")} className="ml-auto text-gold">‹</button>
        </div>
        <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-2">
          {msgs.length === 0 && <p className="pt-4 text-center text-xs text-muted-foreground">{live ? t("kwChatEmpty") : t("kwChatAfterAccept")}</p>}
          {msgs.map((m) => {
            const me = m.user_id === userId;
            const ours = m.clan_id === myClanId;
            return (
              <div key={m.id} className={`flex flex-col ${me ? "items-end" : "items-start"}`}>
                <p className={`text-[10px] ${ours ? "text-gold" : "text-secondary"}`}>{m.author_name ?? "—"} · {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
                <p className={`max-w-[85%] whitespace-pre-wrap break-words px-2.5 py-1.5 text-xs ${me ? "bg-gold/20 border-l-2 border-gold" : "bg-card"}`}>{m.body}</p>
              </div>
            );
          })}
        </div>
        <form
          className="flex shrink-0 items-center gap-2 border-t border-border bg-background/80 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = text.trim();
            if (!body) return;
            setText("");
            const r = await send({ data: { warId, body } });
            if (!r.ok) toast.error(t("error"));
          }}
        >
          <input disabled={!live} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={t("kwTypeMsg")} className="min-w-0 flex-1 rounded-sm border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-gold" />
          <button className="kw-room-send">{t("send")}</button>
        </form>
      </div>
    </>
  );
}
