import { SharedSocialCard } from "@/components/exg/SocialShare";
import { SharedMusicCard } from '@/components/exg/SharedMusicCard';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { closeWar, sendKwMessage } from "@/lib/exg.functions";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { prepareImage, uploadImage, uploadChatVideo, uploadChatVoice } from "@/lib/storage";
import { CHAT_VIDEO_MAX, chatVideoType, emojiOnly, looksLikeVideo, needsStamp } from "@/lib/chat-media";
import { ChatMedia, ChatMediaViewer, ChatReplyBar, ChatReplyQuote, ChatStamp, MediaTile, SwipeReplyRow, useLongPress } from "@/components/exg/ChatMedia";
import { replyLabel } from "@/lib/chat-photo-gesture";
import { EmptyState } from "@/components/exg/AppFrame";
import { BackButton } from "@/components/exg/BackButton";
import { ChatPlaneIcon } from "@/components/exg/icons";
import { StoredAvatar } from "@/components/exg/Img";
import { useFfProfile } from "@/components/exg/FfProfile";
import { Button } from "@/components/ui/button";
import { ReadFailure } from '@/components/exg/ReadFailure';
import { checkedRead, commitRead } from '@/lib/checked-read';
import { ImagePlus, Smile, Send } from "lucide-react";
import { ChatComposer } from "@/components/exg/ChatComposer";
import { VoiceBubble, type VoiceClip } from "@/components/exg/VoiceMessage";
import { isChatVoice } from "@/lib/voice";
import { ChatMessageMenu } from "@/components/exg/ChatMessageMenu";
import { DmInbox, DmThread } from "@/components/exg/DirectMessages";
import { ChatReportDialog, type ChatReportTarget } from '@/components/exg/ChatReports';

type Msg = Database["public"]["Tables"]["messages"]["Row"];
type Author = { id: string; ff_nickname: string | null; avatar_url: string | null };

export const Route = createFileRoute("/mesaje")({
  staticData: { sitemap: false },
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
  validateSearch: (s: Record<string, unknown>): { kw?: string; dm?: string; tab?: "clan"; archive?: boolean } => ({
    ...(s['archive'] === true || s['archive'] === 'true' ? { archive:true } : {}),
    ...(typeof s["kw"] === "string" && s["kw"] ? { kw: s["kw"] } : {}),
    ...(typeof s["dm"] === "string" && /^[0-9a-f-]{36}$/i.test(s["dm"]) ? { dm: s["dm"] } : {}),
    ...(s["tab"] === "clan" ? { tab: "clan" as const } : {}),
  }),
  component: Messages,
});

const EMOJI = ["😀", "😂", "😍", "😎", "🔥", "👍", "👏", "🙏", "💪", "🎉", "🏆", "💎", "❤️", "😢", "😡", "🤝", "✅", "⚔️", "🎯", "👑"];

function Messages() {
  const { t, lang } = useI18n();
  const { ready, userId, membership } = useAuth();
  const search = Route.useSearch();
  const nav = Route.useNavigate();
  if (!ready) return <MessagesHeader />;
  if (!userId)
    return (
      <div className="flex h-full flex-col">
        <MessagesHeader />
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 py-6">
          <ChatPlaneIcon className="h-16 w-16 text-secondary" />
          <Link to="/auth" search={{ next: "/mesaje" }} className="text-sm text-secondary">
            {t("signIn")}
          </Link>
        </main>
      </div>
    );
  if (search.dm) return <DmThread peerId={search.dm} onBack={() => nav({ search: {} })} />;
  const active = membership?.status === "active" && membership.clan?.status === "approved";
  const clanTab = search.tab === "clan" || !!search.kw;
  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-background px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <BackButton onBack={clanTab || search.archive ? () => nav({ search:{} }) : undefined} />
        {clanTab && active ? <><StoredAvatar bucket="clan-logos" path={membership?.clan?.logo_url} fallback={membership?.clan?.name ?? 'CL'} /><h1 className="min-w-0 flex-1 truncate text-base">{membership?.clan?.name}</h1></> : search.archive ? <h1 className="text-base">{lang === 'ru' ? 'Архив чатов' : 'Arhiva chaturilor'}</h1> : <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 text-xs">
          <Button variant={!clanTab ? "default" : "ghost"} onClick={() => nav({ search: {} })} className="h-auto min-h-10 whitespace-normal">{lang === "ru" ? "Диалоги" : "Conversații"}</Button>
          <Button variant={clanTab ? "default" : "ghost"} onClick={() => nav({ search: { tab: "clan" } })} className="h-auto min-h-10 whitespace-normal">{t("clanChat")}</Button>
        </div>}
      </header>
      <div className={`min-h-0 flex-1 ${!clanTab ? "overflow-y-auto" : ""}`}>
        {!clanTab ? (
          <DmInbox archived={!!search.archive} />
        ) : active ? (
          <ClanMessages clanId={membership?.clan_id ?? ""} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-4 py-6">
            <ChatPlaneIcon className="h-16 w-16 text-secondary" />
            <EmptyState title={membership?.status === "pending" ? t("pendingJoin") : t("chatLocked")} />
            <Link to="/clanuri" className="text-sm text-secondary">
              {t("clans")} ›
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** Clan chat plus, while a KW is active, the clan-vs-clan conversation as a second tab. */
function ClanMessages({ clanId }: { clanId: string }) {
  const { t } = useI18n();
  const { kw } = Route.useSearch();
  const nav = Route.useNavigate();
  const qc = useQueryClient();
  const war = useQuery({
    queryKey: ["my-active-war", clanId],
    queryFn: async () => {
      const { data: w, error } = await supabase
        .from("clan_wars")
        .select("*")
        .eq("status", "active")
        .or(`from_clan_id.eq.${clanId},to_clan_id.eq.${clanId}`)
        .order("accepted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!w) return null;
      const otherId = w.from_clan_id === clanId ? w.to_clan_id : w.from_clan_id;
      const other = otherId ? await checkedRead(supabase.from('clans').select('id,name,logo_url').eq('id', otherId).maybeSingle()) : null;
      return { ...w, other };
    },
  });
  useEffect(() => {
    const ch = supabase
      .channel(`mywar-${clanId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "clan_wars" }, () => qc.invalidateQueries({ queryKey: ["my-active-war", clanId] }))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [clanId, qc]);
  const w = war.data;
  const showKw = !!w && kw === w.id;
  return (
    <div className="flex h-full flex-col">
      {war.isError && <ReadFailure busy={war.isFetching} onRetry={() => war.refetch()}/>}
      {w && (
        <div className="grid shrink-0 grid-cols-2 gap-1 border-b border-border bg-card/80 px-3 pb-1.5 pt-[calc(0.375rem+env(safe-area-inset-top))] text-xs font-semibold">
          <button onClick={() => nav({ search: { tab: "clan" } })} className={`rounded-full py-1.5 ${!showKw ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{t("clanChat")}</button>
          <button onClick={() => nav({ search: { kw: w.id } })} className={`truncate rounded-full px-2 py-1.5 ${showKw ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>⚔️ KW · {w.other?.name ?? "?"}</button>
        </div>
      )}
      <div className="min-h-0 flex-1">{showKw ? <KwChat war={w} clanId={clanId} /> : <ChatRoom clanId={clanId} />}</div>
    </div>
  );
}

type KwMsg = Database["public"]["Tables"]["kw_messages"]["Row"];

function KwChat({ war, clanId }: { war: Database["public"]["Tables"]["clan_wars"]["Row"] & { other: { id: string; name: string | null; logo_url: string | null } | null }; clanId: string }) {
  const { t } = useI18n();
  const { userId, ledClan } = useAuth();
  const isLeader = ledClan?.id === clanId && ledClan.status === "approved";
  const profile = useFfProfile();
  const send = useServerFn(sendKwMessage);
  const close = useServerFn(closeWar);
  const [msgs, setMsgs] = useState<KwMsg[]>([]);
  const [readFailed, setReadFailed] = useState(false), [reload, setReload] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    void commitRead(supabase.from('kw_messages').select('*').eq('war_id', war.id).order('created_at').limit(300), data => { if (live) { setMsgs(data ?? []); setReadFailed(false); } }).catch(() => { if (live) setReadFailed(true); });
    const ch = supabase
      .channel(`kwchat-${war.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "kw_messages", filter: `war_id=eq.${war.id}` }, (p) => {
        const m = p.new as KwMsg;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      })
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, [war.id, reload]);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [msgs]);
  const side = war.from_clan_id === clanId ? "from" : "to";
  const iClosed = side === "from" ? war.from_closed : war.to_closed;
  const otherClosed = side === "from" ? war.to_closed : war.from_closed;
  return (
    <div className="flex h-full flex-col">
      {readFailed && <ReadFailure onRetry={() => setReload(value => value + 1)}/>}
      <header className="relative flex shrink-0 items-center gap-3 border-b border-border bg-background/90 px-3 py-2.5 backdrop-blur">
        <BackButton />
        <StoredAvatar bucket="clan-logos" path={war.other?.logo_url ?? null} fallback={war.other?.name ?? "CL"} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base">VS {war.other?.name ?? "?"}</h1>
          <p className="text-xs text-muted-foreground">{t("kwClanChat")} · {war.format}</p>
        </div>
      </header>
      <details className="shrink-0 border-b border-border bg-card/80 px-4 py-2 text-xs">
        <summary className="cursor-pointer text-primary">📜 {t("kwRulesLabel")}</summary>
        <p className="mt-1 whitespace-pre-wrap text-sm">{war.rules}</p>
      </details>
      <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {msgs.map((m) => {
          const mine = m.user_id === userId;
          const ours = m.clan_id === clanId;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : ours ? "bg-muted" : "border border-secondary/50 bg-secondary/15"}`}>
                {!mine && (
                  <button type="button" className="block text-left" onClick={() => m.user_id && profile.open({ userId: m.user_id, nickname: m.author_name ?? null, clanName: war.other?.name ?? null })}>
                    <p className="text-[11px] font-semibold opacity-80">{m.author_name ?? "—"}{!ours && war.other?.name ? ` · ${war.other.name}` : ""}</p>
                  </button>
                )}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="shrink-0 space-y-2 border-t border-border bg-background/90 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2">
        {otherClosed && !iClosed && <p className="text-center text-xs text-gold">{t("kwOtherClosed")}</p>}
        {isLeader ? (
          iClosed ? (
            <p className="text-center text-xs text-muted-foreground">{t("kwWaitOther")}</p>
          ) : (
            <button
              disabled={busy}
              className="w-full rounded-full border border-border py-1.5 text-xs font-semibold text-muted-foreground"
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await close({ data: { warId: war.id } });
                  if (!r.ok) toast.error(t("error"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              🏁 {t("kwClose")}
            </button>
          )
        ) : (
          <p className="text-center text-[11px] text-muted-foreground">{t("kwLeaderClose")}</p>
        )}
        <ChatComposer value={text} onChange={setText} maxLength={1000} onSend={async () => {
          const body = text.trim(); if (!body || busy) return;
          setBusy(true);
          try { const r = await send({ data: { warId: war.id, body } }); if (r.ok) setText(""); else toast.error(t("error")); }
          catch { toast.error(t("error")); } finally { setBusy(false); }
        }} disabled={busy} />
      </div>
      {profile.node}
    </div>
  );
}

function MessagesHeader() {
  const { t } = useI18n();
  return (
    <header className="relative flex shrink-0 items-center gap-3 border-b border-border bg-background/90 px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur">
      <BackButton />

    </header>
  );
}

function ChatRoom({ clanId }: { clanId: string }) {
  const [report, setReport] = useState<ChatReportTarget | null>(null);
  const { t, lang } = useI18n();
  const { userId, membership, isAdmin } = useAuth();
  const clan = membership?.clan;
  const isMod = clan?.leader_id === userId || isAdmin;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [authors, setAuthors] = useState<Record<string, Author>>({});
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState<'initial' | 'older' | null>(null), [reload, setReload] = useState(0);
  const historyLoaded = useRef(false);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const likes = useQuery({ queryKey: ["clan-message-likes", clanId], refetchInterval: 4000, queryFn: async () => {
    const ids = msgs.map(m => m.id); if (!ids.length) return [];
    const { data, error } = await supabase.from("clan_message_likes").select("message_id,user_id").in("message_id", ids);
    if (error) throw error; return data ?? [];
  }});
  const qc = useQueryClient();
  async function like(id: string) { const { error } = await supabase.rpc("clan_message_like", { _id: id }); if (error) toast.error(t("error")); void qc.invalidateQueries({ queryKey: ["clan-message-likes", clanId] }); }
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [viewer, setViewer] = useState<Msg | null>(null);
  const [pending, setPending] = useState<{ url: string; pct: number } | null>(null);
  const press = useLongPress(setMenu);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stick = useRef(true);
  const profile = useFfProfile();

  const loadAuthors = useCallback(
    async (ids: string[]) => {
      const missing = [...new Set(ids)].filter((id) => !authors[id]);
      if (!missing.length) return;
      const { data } = await supabase.from("profiles").select("id, ff_nickname, avatar_url").in("id", missing);
      if (data) setAuthors((a) => ({ ...a, ...Object.fromEntries(data.map((p) => [p.id, p])) }));
    },
    [authors],
  );

  const markRead = useCallback(() => {
    if (userId) supabase.from("clan_members").update({ last_read_at: new Date().toISOString() }).eq("clan_id", clanId).eq("user_id", userId).then(() => {});
  }, [clanId, userId]);

  useEffect(() => {
    let live = true;
    historyLoaded.current = false;
    (async () => {
      const data = await checkedRead(supabase.from("messages").select("*").eq("clan_id", clanId).order("created_at", { ascending: false }).limit(60));
      if (!live) return;
      const list = (data ?? []).reverse();
      setMsgs(list);
      setHasMore((data ?? []).length === 60);
      setLoading(false);
      setReadError(null); historyLoaded.current = true;
      loadAuthors(list.map((m) => m.user_id));
      markRead();
    })().catch(() => { if (live) { setLoading(false); setReadError('initial'); } });
    const ch = supabase
      .channel(`chat-${clanId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `clan_id=eq.${clanId}` }, (p) => {
        if (p.eventType === "INSERT") {
          const m = p.new as Msg;
          setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
          loadAuthors([m.user_id]);
          if (historyLoaded.current) markRead();

        } else if (p.eventType === "UPDATE") {
          const m = p.new as Msg;
          setMsgs((cur) => cur.map((x) => (x.id === m.id ? m : x)));
        }
      })
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clanId, reload]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs, pending]);

  const loadOlder = async () => {
    const first = msgs[0];
    if (!first) return;
    const el = scroller.current;
    const prevH = el?.scrollHeight ?? 0;
    const { data, error } = await supabase.from("messages").select("*").eq("clan_id", clanId).lt("created_at", first.created_at).order("created_at", { ascending: false }).limit(60);
    if (error) { setReadError('older'); return; }
    setReadError(null);
    const older = (data ?? []).reverse();
    setHasMore((data ?? []).length === 60);
    stick.current = false;
    setMsgs((cur) => [...older, ...cur]);
    loadAuthors(older.map((m) => m.user_id));
    requestAnimationFrame(() => el && (el.scrollTop = el.scrollHeight - prevH));
  };

  const send = async (imagePath?: string, replyText?: string, replyId?: string) => {
    const body = replyText ?? text.trim();
    if ((!body && !imagePath) || !userId || sending) return false;
    setSending(true);
    stick.current = true;
    try {
      if (editing && !imagePath && replyText === undefined) {
        const { error } = await supabase.from("messages").update({ body }).eq("id", editing.id);
        if (error) throw error;
        setEditing(null);
      } else {
        const { data, error } = await supabase
          .from("messages")
          .insert({ clan_id: clanId, user_id: userId, body: body || null, image_path: imagePath ?? null, reply_to: replyId ?? replyTo?.id ?? null })
          .select()
          .single();
        if (error) throw error;
        setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data]));
        if (replyText === undefined) setReplyTo(null);
      }
      if (replyText === undefined) setText("");
      setEmojiOpen(false);
      return true;
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("rate_limited") ? t("rateLimited") : t("error"));
      return false;
    } finally {
      setSending(false);
    }
  };

  const onVoice = async (clip: VoiceClip, replyId?: string) => {
    if (!userId || sending) return false;
    setSending(true);
    stick.current = true;
    try {
      const path = await uploadChatVoice(clanId, clip);
      if (!path) throw new Error("upload");
      const { data, error } = await supabase
        .from("messages")
        .insert({ clan_id: clanId, user_id: userId, image_path: path, voice_ms: clip.ms, voice_wave: clip.wave, reply_to: replyId ?? replyTo?.id ?? null })
        .select()
        .single();
      if (error) throw error;
      setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data]));
      if (!replyId) setReplyTo(null);
      return true;
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("rate_limited") ? t("rateLimited") : t("error"));
      return false;
    } finally {
      setSending(false);
    }
  };

  const onVideo = async (f: File) => {
    const type = chatVideoType(f);
    if (!type || f.size > CHAT_VIDEO_MAX) {
      toast.error(!type ? (lang === "ru" ? "Этот формат видео не поддерживается" : "Acest format video nu este acceptat") : (lang === "ru" ? "Видео слишком большое (до 100 МБ)" : "Videoclipul este prea mare (maximum 100 MB)"));
      return;
    }
    const url = URL.createObjectURL(f);
    stick.current = true;
    setPending({ url, pct: 0 });
    try {
      const path = await uploadChatVideo(clanId, f, type, (pct) => setPending((cur) => (cur ? { ...cur, pct } : cur)));
      await send(path);
    } catch { toast.error(t("error")); }
    finally { setPending(null); URL.revokeObjectURL(url); }
  };

  const onFile = async (f: File | undefined) => {
    if (!f || sending || uploadProgress != null || pending) return;
    if (looksLikeVideo(f)) return onVideo(f);
    setUploadProgress(0);
    try {
      const blob = await prepareImage(f, 5);
      if (!blob) { toast.error(t("photoTooBig")); return; }
      const path = await uploadImage("chat-images", clanId, blob, setUploadProgress);
      if (!path) { toast.error(t("error")); return; }
      await send(path);
    } catch { toast.error(t("error")); }
    finally { setUploadProgress(null); }
  };

  const act = async (m: Msg, a: "reply" | "edit" | "delete" | "copy" | "pin" | "report") => {
    if (a === "reply") setReplyTo(m), setEditing(null), field.current?.focus();
    if (a === "edit") setEditing(m), setReplyTo(null), setText(m.body ?? "");
    if (a === "copy" && m.body) navigator.clipboard.writeText(m.body).then(() => toast.success(t("copied")));
    if (a === "delete") await supabase.from("messages").update({ deleted: true }).eq("id", m.id);
    if (a === "pin") await supabase.from("messages").update({ pinned: !m.pinned }).eq("id", m.id);
    if (a === "report") {
      const { error } = await supabase.from("message_reports").insert({ message_id: m.id, reporter_id: userId ?? "" });
      toast[error ? "error" : "success"](error ? t("error") : t("reported"));
    }
  };

  const pinnedMsg = [...msgs].reverse().find((m) => m.pinned && !m.deleted);
  const time = (s: string) => new Date(s).toLocaleTimeString(lang === "ru" ? "ru-RU" : "ro-RO", { hour: "2-digit", minute: "2-digit" });
  const day = (s: string) => new Date(s).toLocaleDateString(lang === "ru" ? "ru-RU" : "ro-RO", { day: "numeric", month: "long" });

  if (!clan) return null;
  return (
    <div className="chat-normal flex h-full flex-col">
      {readError && <ReadFailure onRetry={() => readError === 'older' ? loadOlder() : setReload(value => value + 1)}/>}
      <ChatReportDialog target={report} onClose={() => setReport(null)} />
      {(pinnedMsg || clan.announcement) && (
        <div className="border-b border-border bg-card/80 px-4 py-2 text-xs">
          <span className="text-primary">📌 {t("pinned")}: </span>
          <span className="line-clamp-1">{pinnedMsg?.body ?? (pinnedMsg ? (isChatVoice(pinnedMsg.image_path) ? "🎤" : t("photo")) : clan.announcement)}</span>
        </div>
      )}
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="chat-thread min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
      >
        {hasMore && (
          <button onClick={loadOlder} className="mx-auto block rounded-full bg-card px-3 py-1 text-xs text-muted-foreground">
            ↑
          </button>
        )}
        {loading && <p className="text-center text-sm text-muted-foreground">{t("loading")}</p>}
        {!loading && msgs.length === 0 && <p className="pt-10 text-center text-sm text-muted-foreground">{t("noMessages")}</p>}
        {msgs.map((m, i) => {
          const mine = m.user_id === userId;
          const a = authors[m.user_id];
          const prev = msgs[i - 1];
          const next = msgs[i + 1];
          const stamp = needsStamp(prev?.created_at, m.created_at);
          const firstOfGroup = stamp || prev?.user_id !== m.user_id;
          const lastOfGroup = !next || next.user_id !== m.user_id || needsStamp(m.created_at, next.created_at);
          const quoted = m.reply_to ? msgs.find((x) => x.id === m.reply_to) : null;
          const count = likes.data?.filter(l => l.message_id === m.id).length ?? 0;
          const shared = !!m.body && /exgame\.app\/stiri\/(story|postare)\//.test(m.body);
          const music = !!m.body && /exgame\.app\/piesa\//.test(m.body);
          const openProfile = () => profile.open({ userId: m.user_id, nickname: a?.ff_nickname ?? null, avatar: a?.avatar_url ?? null, clanName: clan.name, registered: true });

          return (
            <div key={m.id}>
              {stamp && <ChatStamp iso={m.created_at} />}
              {!mine && firstOfGroup && <button type="button" className="chat-name" onClick={openProfile}>{a?.ff_nickname ?? "…"}</button>}
              <SwipeReplyRow mine={mine} className={firstOfGroup && mine ? "mt-2" : ""} onReply={m.deleted ? undefined : () => void act(m, "reply")}>
                {!mine && <span className="chat-row-avatar">{lastOfGroup && (
                  <button type="button" aria-label={a?.ff_nickname ?? "EX"} onClick={openProfile}>
                    <StoredAvatar bucket="avatars" path={a?.avatar_url ?? null} fallback={(a?.ff_nickname ?? "EX").slice(0, 2)} className="h-7 w-7 !rounded-full" />
                  </button>
                )}</span>}
                <div className="chat-stack" {...(m.deleted ? {} : press(m.id))} onDoubleClick={() => { if (!m.deleted) void like(m.id); }}>
                  {m.edited_at && !m.deleted && <span className="chat-edited">{t("edited")}</span>}
                  {quoted && !m.deleted && <ChatReplyQuote label={replyLabel(lang === "ru", mine, quoted.user_id === userId, authors[quoted.user_id]?.ff_nickname ?? "EX")}
                    path={quoted.deleted ? null : quoted.image_path} text={quoted.deleted ? t("deletedMsg") : (quoted.body ?? "").slice(0, 120)} onOpen={() => setViewer(quoted)} />}
                  {m.deleted ? (
                    <p className="chat-pill italic opacity-70">{t("deletedMsg")}</p>
                  ) : (
                    <>
                      {m.image_path && (isChatVoice(m.image_path) ? <VoiceBubble path={m.image_path} ms={m.voice_ms} wave={m.voice_wave} /> : <ChatMedia path={m.image_path} onOpen={() => setViewer(m)} />)}
                      {shared ? <SharedSocialCard body={m.body ?? ""} /> : music ? <div className="chat-pill"><SharedMusicCard body={m.body ?? ""} /></div> : !m.body ? null : emojiOnly(m.body) ? <p className="chat-emoji">{m.body}</p> : <p className={`chat-pill ${m.pinned ? "ring-1 ring-gold" : ""}`}>{m.body}</p>}
                    </>
                  )}
                  {count > 0 && <span className="chat-heart">❤️{count > 1 ? ` ${count}` : ""}</span>}
                  {!m.deleted && <ChatMessageMenu open={menu === m.id} onOpenChange={(on) => setMenu(on ? m.id : null)} onReport={() => setReport({id:m.user_id,kind:'clan',message:m.id})} time={time(m.created_at)} mine={mine} canDelete={mine || isMod} canEdit={mine && !!m.body && !shared && !music}
                    onLike={() => void like(m.id)} onReply={() => void act(m, "reply")} onEdit={() => void act(m, "edit")} onDelete={() => void act(m, "delete")} />}
                </div>
              </SwipeReplyRow>
            </div>
          );
        })}
        {pending && <div className="chat-row mine"><div className="chat-stack"><MediaTile url={pending.url} video pct={pending.pct} label={lang === "ru" ? "Видео загружается" : "Videoclipul se încarcă"} /></div></div>}
      </div>

      {(replyTo || editing) && (
        <ChatReplyBar title={editing ? t("editing") : `${t("replyingTo")} ${authors[replyTo?.user_id ?? ""]?.ff_nickname ?? ""}`} text={((editing ?? replyTo)?.body ?? "").slice(0, 80)} path={editing ? null : replyTo?.image_path}
          onCancel={() => { setReplyTo(null); if (editing) { setEditing(null); setText(""); } }} />
      )}
      <ChatComposer value={text} onChange={setText} onSend={() => void send()} onPhoto={editing ? undefined : f => void onFile(f)} onVoice={editing ? undefined : async (clip) => { await onVoice(clip); }} fieldRef={field} allowVideo uploadProgress={uploadProgress} disabled={sending || uploadProgress != null || !!pending} />
      {viewer?.image_path && (
        <ChatMediaViewer path={viewer.image_path} onClose={() => setViewer(null)}
          name={viewer.user_id === userId ? (lang === "ru" ? "Ты" : "Tu") : authors[viewer.user_id]?.ff_nickname ?? "EX"} when={`${day(viewer.created_at)}, ${time(viewer.created_at)}`}
          avatar={<StoredAvatar bucket="avatars" path={authors[viewer.user_id]?.avatar_url ?? null} fallback={(authors[viewer.user_id]?.ff_nickname ?? "EX").slice(0, 2)} className="h-11 w-11 !rounded-full" />}
          onReply={(replyText) => send(undefined, replyText, viewer.id)} onReplyVoice={(clip) => onVoice(clip, viewer.id)} />
      )}
      {profile.node}
    </div>
  );
}
