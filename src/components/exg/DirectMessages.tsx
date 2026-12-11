import { SharedSocialCard } from "./SocialShare";
import { SharedMusicCard } from './SharedMusicCard';
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, Flag, MoreVertical, Star, Trash2, Pencil, Send, X, Phone, Video } from "lucide-react";
import { useVoiceCalls } from './VoiceCalls';
import { useCallHistory, CallRow } from './CallHistory';
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { checkedRead } from '@/lib/checked-read';
import { compareInbox } from '@/lib/dm-inbox-order';
import { ReadFailure } from './ReadFailure';
import { useI18n } from "@/lib/i18n";
import { StoredAvatar } from "./Img";
import { useFfProfile } from "./FfProfile";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prepareImage, uploadImage, uploadChatVideo, uploadChatVoice } from "@/lib/storage";
import { isChatVoice } from "@/lib/voice";
import { VoiceBubble, type VoiceClip } from "./VoiceMessage";
import { CHAT_VIDEO_MAX, chatVideoType, emojiOnly, looksLikeVideo, needsStamp } from "@/lib/chat-media";
import { ChatMedia, ChatMediaViewer, ChatReplyBar, ChatReplyQuote, ChatStamp, MediaTile, SwipeReplyRow, useLongPress } from "./ChatMedia";
import { replyLabel } from "@/lib/chat-photo-gesture";
import { ChatMessageMenu } from "./ChatMessageMenu";
import { ChatComposer } from "./ChatComposer";
import { BackButton } from './BackButton';
import { PlayerClanName } from './PlayerClanName';
import { ChatReportDialog, type ChatReportTarget } from './ChatReports';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export type DmPeer = { id: string; nickname: string | null; avatar: string | null; level: number | null; clanName: string | null };

const W = {
  ro: { chats: "Conversații", empty: "Urmărește sau adaugă prieteni ca să le poți scrie.", write: "Scrie un mesaj…", start: "Scrie primul mesaj", like: "Apreciază", reply: "Răspunde", edit: "Editează", remove: "Șterge", cancel: "Anulează", edited: "editat", you: "Tu: ", locked: "Nu mai poți scrie acestui jucător.", error: "Nu s-a putut", noClan: "Fără clan", replying: "Răspunzi lui", editing: "Editezi mesajul" },
  ru: { chats: "Диалоги", empty: "Подпишись или добавь друзей, чтобы им писать.", write: "Напиши сообщение…", start: "Напиши первое сообщение", like: "Нравится", reply: "Ответить", edit: "Изменить", remove: "Удалить", cancel: "Отмена", edited: "изменено", you: "Ты: ", locked: "Ты больше не можешь писать этому игроку.", error: "Не удалось", noClan: "Без клана", replying: "Ответ для", editing: "Изменение сообщения" },
};
function useW() {
  return W[useI18n().lang === "ru" ? "ru" : "ro"];
}
function ago(iso: string, ru: boolean) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return ru ? "сейчас" : "acum";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  return `${Math.round(h / 24)}${ru ? " д" : " z"}`;
}

export function PlayerSquareRow({ p, sub, right, onClick }: { p: DmPeer; sub?: React.ReactNode; right?: React.ReactNode; onClick?: () => void }) {
  const w = useW();
  return (
    <div className="ff-search-game-row dm-row">
      <button onClick={onClick} className="ff-search-profile" aria-label={p.nickname ?? "—"}>
        <span className="ff-search-avatar">
          <StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? "EX").slice(0, 2).toUpperCase()} className="ff-search-avatar-image" />
        </span>
        <span className="ff-search-copy">
          <b className="ff-search-name">{p.nickname ?? "—"}</b>
          <span className="ff-search-details">
            {sub ? <span className="ff-search-clan">{sub}</span> : <PlayerClanName player={{ id: p.id, clanName: null }} />}
            <span className="ff-search-level">Nv.{p.level ?? "—"}</span>
          </span>
        </span>
      </button>
      {right}
    </div>
  );
}

export function DmInbox({ archived = false }: { archived?: boolean }) {
  const { userId } = useAuth();
  const navigate = useNavigate();
  const [report, setReport] = useState<ChatReportTarget | null>(null);
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: ['chat-preferences'], queryFn: async () => { const { data, error } = await supabase.from('chat_preferences').select('*'); if(error) throw error; return data ?? []; } });
  const change = async (peer: string, action: string) => { const { error } = await supabase.rpc('chat_preference', { _peer: peer, _action: action }); if(error) toast.error(action === 'favorite' ? 'Maximum 3 ★' : 'Eroare'); else void qc.invalidateQueries({ queryKey:['chat-preferences'] }); };

  const w = useW();
  const { lang } = useI18n();
  const q = useQuery({
    queryKey: ["dm-inbox", userId],
    refetchInterval: 8000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dm_inbox");
      if (error) throw error;
      return data ?? [];
    },
  });
  if (q.isPending || prefs.isPending) return <p className="p-6 text-center text-muted-foreground">…</p>;
  if ((q.isError && !q.data) || (prefs.isError && !prefs.data)) return <ReadFailure onRetry={() => Promise.all([q.refetch(), prefs.refetch()])}/>;
  if (!q.data?.length) return <p className="p-6 text-center text-sm text-muted-foreground">{w.empty}</p>;
  const favorites = new Set(prefs.data?.filter(p => p.favorite).map(p => p.peer_id));
  const list = q.data.filter(r => { const p = prefs.data?.find(p => p.peer_id === r.peer_id); return archived ? !!p?.archived : !p?.archived && !p?.hidden; }).sort((a,b) => compareInbox(a, b, favorites));
  const ru = lang === 'ru';
  return (<>
    {(q.isError || prefs.isError) && <ReadFailure onRetry={() => Promise.all([q.refetch(), prefs.refetch()])}/>}
    <ul className="soft-dim m-3 space-y-2 empty:hidden">
      {list.map((r) => (
        <li key={r.peer_id} className="ff-search-result">
            <PlayerSquareRow
              p={{ id: r.peer_id, nickname: r.nickname, avatar: r.avatar, level: r.level, clanName: r.clan_name }}
              onClick={() => { void navigate({to:'/mesaje',search:{dm:r.peer_id}}); }}
              sub={
                r.last_body ? (
                  <span className={Number(r.unread) ? "font-bold text-foreground" : ""}>
                    {r.last_mine ? w.you : ""}
                    {r.last_body.slice(0, 40)} · {ago(r.last_at ?? new Date().toISOString(), lang === "ru")}
                  </span>
                ) : undefined
              }
              right={<div className="flex shrink-0 items-center gap-1">
                {prefs.data?.find(p => p.peer_id === r.peer_id)?.favorite && <Star size={16} className="fill-gold text-gold" />}
                {!!Number(r.unread) && <span className="dm-unread" role="status" aria-label={ru ? `${r.unread} непрочитанных сообщений` : `${r.unread} mesaje necitite`}>{Number(r.unread) > 99 ? "99+" : Number(r.unread)}</span>}
                <DropdownMenu modal={false}><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={ru?'Действия чата':'Opțiuni chat'}><MoreVertical /></Button></DropdownMenuTrigger><DropdownMenuContent side="bottom" align="end">
                  <DropdownMenuItem onSelect={() => void change(r.peer_id, archived ? 'restore' : 'archive')}><Archive />{archived ? (ru?'Разархивировать':'Dezarhivează') : (ru?'Архивировать':'Arhivează')}</DropdownMenuItem>
                  {!archived && <DropdownMenuItem onSelect={() => void change(r.peer_id,'favorite')}><Star />{prefs.data?.find(p => p.peer_id === r.peer_id)?.favorite ? (ru?'Убрать ★':'Scoate ★') : (ru?'В избранное ★':'Favorit ★')}</DropdownMenuItem>}
                  <DropdownMenuItem onSelect={() => void change(r.peer_id,'hide')}><Trash2 />{ru?'Удалить чат':'Șterge chatul'}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setReport({id:r.peer_id,kind:'conversation'})}><Flag />{ru?'Пожаловаться':'Raportează'}</DropdownMenuItem>
                </DropdownMenuContent></DropdownMenu>
              </div>}
            />
        </li>
      ))}
    </ul><ChatReportDialog target={report} onClose={() => setReport(null)} /></>
  );
}

type Dm = { id: string; sender_id: string; body: string; image_path: string | null; voice_ms: number | null; voice_wave: string | null; reply_to: string | null; edited_at: string | null; deleted: boolean; created_at: string; read_at: string | null };

export function DmThread({ peerId, onBack }: { peerId: string; onBack: () => void }) {
  const w = useW();
  const calls = useVoiceCalls();
  const callLog = useCallHistory(peerId);
  const { lang } = useI18n();
  const [report, setReport] = useState<ChatReportTarget | null>(null);
  const { userId, profile: me } = useAuth();
  const qc = useQueryClient();
  const profile = useFfProfile();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [replyTo, setReplyTo] = useState<Dm | null>(null);
  const [editing, setEditing] = useState<Dm | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [viewer, setViewer] = useState<Dm | null>(null);
  const [pending, setPending] = useState<{ url: string; pct: number } | null>(null);
  const press = useLongPress(setMenu);
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const peer = useQuery({
    queryKey: ["dm-peer", peerId, userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dm_peer", { _peer: peerId });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  const msgs = useQuery({
    queryKey: ["dm-thread", peerId, userId],
    enabled: !!userId,
    refetchInterval: 4000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("direct_messages")
        .select("id,sender_id,body,image_path,voice_ms,voice_wave,reply_to,edited_at,deleted,created_at,read_at")
        .or(`and(sender_id.eq.${userId},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${userId})`)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      const list = ((data ?? []) as Dm[]).reverse();
      const ids = list.map((m) => m.id);
      const likes = ids.length ? (await checkedRead(supabase.from("direct_message_likes").select("message_id,user_id").in("message_id", ids))) ?? [] : [];
      return { list, likes };
    },
  });
  const count = msgs.data?.list.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
    if (count) supabase.rpc("dm_mark_read", { _peer: peerId }).then(() => qc.invalidateQueries({ queryKey: ["dm-inbox"] }));
  }, [count, peerId, qc]);
  useEffect(() => { if (pending) end.current?.scrollIntoView({ block: "end" }); }, [!!pending]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["dm-thread", peerId] });
  // Typing indicator: only a "typing" flag travels over a per-conversation broadcast, never message text.
  const [peerTyping, setPeerTyping] = useState(false);
  const typingChan = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyping = useRef(0);
  useEffect(() => {
    if (!userId) return;
    const key = [userId, peerId].sort().join(":");
    let clear: ReturnType<typeof setTimeout> | undefined;
    const ch = supabase.channel(`dm-typing:${key}`, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "typing" }, ({ payload }) => {
      if (payload?.from !== peerId) return;
      setPeerTyping(!!payload.on);
      clearTimeout(clear);
      if (payload.on) clear = setTimeout(() => setPeerTyping(false), 4000);
    }).subscribe();
    typingChan.current = ch;
    return () => { clearTimeout(clear); typingChan.current = null; void supabase.removeChannel(ch); };
  }, [userId, peerId]);
  function onType(v: string) {
    setBody(v);
    const now = Date.now();
    if (v && now - lastTyping.current < 1500) return;
    lastTyping.current = v ? now : 0;
    void typingChan.current?.send({ type: "broadcast", event: "typing", payload: { from: userId, on: !!v } });
  }
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  async function like(id: string) {
    const { error } = await supabase.rpc("dm_like", { _id: id });
    if (error) toast.error(w.error);
    refresh();
  }
  function tap(id: string) {
    const now = Date.now();
    if (lastTap.current?.id === id && now - lastTap.current.t < 350) {
      lastTap.current = null;
      like(id);
    } else lastTap.current = { id, t: now };
  }
  async function send(imagePath?: string) {
    if ((!body.trim() && !imagePath) || busy) return;
    setBusy(true);
    const { error } = imagePath
      ? await supabase.rpc("dm_send_photo", { _to: peerId, _path: imagePath, _body: body, ...(replyTo ? { _reply: replyTo.id } : {}) })
      : editing
      ? await supabase.rpc("dm_edit", { _id: editing.id, _body: body })
      : await supabase.rpc("dm_send", { _to: peerId, _body: body, ...(replyTo ? { _reply: replyTo.id } : {}) });
    setBusy(false);
    if (error) {
      toast.error(w.error);
      return;
    }
    onType("");
    setEditing(null);
    setReplyTo(null);
    refresh();
    qc.invalidateQueries({ queryKey: ["dm-inbox"] });
  }
  async function onVideo(f: File) {
    const type = chatVideoType(f);
    if (!type || f.size > CHAT_VIDEO_MAX) {
      toast.error(!type ? (lang === "ru" ? "Этот формат видео не поддерживается" : "Acest format video nu este acceptat") : (lang === "ru" ? "Видео слишком большое (до 100 МБ)" : "Videoclipul este prea mare (maximum 100 MB)"));
      return;
    }
    const url = URL.createObjectURL(f);
    setBusy(true);
    setPending({ url, pct: 0 });
    try {
      const path = await uploadChatVideo(`dm/${userId}/${peerId}`, f, type, (pct) => setPending((cur) => (cur ? { ...cur, pct } : cur)));
      const { error } = await supabase.rpc("dm_send_photo", { _to: peerId, _path: path, _body: body, ...(replyTo ? { _reply: replyTo.id } : {}) });
      if (error) throw error;
      setBody(""); setReplyTo(null); await refresh(); qc.invalidateQueries({ queryKey: ["dm-inbox"] });
    } catch { toast.error(w.error); } finally { setBusy(false); setPending(null); URL.revokeObjectURL(url); }
  }
  async function onVoice(clip: VoiceClip, replyId?: string) {
    if (!userId) return false;
    const reply = replyId ?? replyTo?.id;
    try {
      const path = await uploadChatVoice(`dm/${userId}/${peerId}`, clip);
      if (!path) throw Error("upload");
      const { error } = await supabase.rpc("dm_send_voice", { _to: peerId, _path: path, _ms: clip.ms, _wave: clip.wave, ...(reply ? { _reply: reply } : {}) });
      if (error) throw error;
      if (!replyId) setReplyTo(null);
      await refresh(); qc.invalidateQueries({ queryKey: ["dm-inbox"] });
      return true;
    } catch { toast.error(lang === "ru" ? "Голосовое сообщение не отправлено" : "Mesajul vocal nu a fost trimis"); return false; }
  }
  async function onPhoto(f: File | undefined) {
    if (!f || !userId || busy) return;
    if (looksLikeVideo(f)) return onVideo(f);
    setBusy(true);
    setUploadProgress(0);
    try {
      const blob = await prepareImage(f, 5);
      if (!blob) throw Error("photo");
      const path = await uploadImage("chat-images", `dm/${userId}/${peerId}`, blob, setUploadProgress);
      if (!path) throw Error("upload");
      const { error } = await supabase.rpc("dm_send_photo", { _to: peerId, _path: path, _body: body, ...(replyTo ? { _reply: replyTo.id } : {}) });
      if (error) throw error;
      setBody(""); setReplyTo(null); refresh(); qc.invalidateQueries({ queryKey: ["dm-inbox"] });
    } catch { toast.error(w.error); } finally { setBusy(false); setUploadProgress(null); }
  }
  const p = peer.data;
  const byId = new Map(msgs.data?.list.map((m) => [m.id, m]) ?? []);
  const nick = (id: string) => (id === userId ? me?.ff_nickname : p?.nickname) ?? "EX";
  return (
    <div className="dm-thread flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-background/90 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur">
        <BackButton onBack={onBack} />
        <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => profile.open({ userId: peerId, nickname: p?.nickname ?? null })}>
          <StoredAvatar bucket="avatars" path={p?.avatar ?? null} fallback={(p?.nickname ?? "EX").slice(0, 2)} className="h-11 w-11 shrink-0 rounded-md" />
          <span className="min-w-0">
            <b className="block truncate text-gold">{p?.nickname ?? "…"}</b>
            <span className="block truncate text-xs text-muted-foreground">
              <PlayerClanName player={{ id: peerId, clanName: null }} /> · Nv.{p?.level ?? "—"}
            </span>
          </span>
        </button>
        <Button variant="ghost" size="icon" disabled={!p?.allowed || calls.busy} aria-label={lang === 'ru' ? 'Аудиозвонок' : 'Apel audio'} title={lang === 'ru' ? 'Аудиозвонок' : 'Apel audio'} onClick={() => calls.start(peerId)}><Phone className="size-5 text-secondary" /></Button>
        <Button variant="ghost" size="icon" disabled={!p?.allowed || calls.busy} aria-label={lang === 'ru' ? 'Видеозвонок' : 'Apel video'} title={lang === 'ru' ? 'Видеозвонок' : 'Apel video'} onClick={() => calls.start(peerId, 'video')}><Video className="size-5 text-secondary" /></Button>
      </header>
      <main className="chat-thread min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {(msgs.isError || peer.isError) && <ReadFailure onRetry={() => Promise.all([msgs.refetch(), peer.refetch()])}/>}
        {msgs.data && !msgs.data.list.length && <p className="mt-10 text-center text-sm text-muted-foreground">{w.start}</p>}
        {msgs.data?.list.map((m, i, arr) => {
          const prevAt = i ? arr[i - 1]!.created_at : '';
          const before = callLog.filter(c => c.at > prevAt && c.at <= m.created_at).sort((a, b) => a.at.localeCompare(b.at));
          const mine = m.sender_id === userId;
          const ls = msgs.data?.likes.filter((l) => l.message_id === m.id) ?? [];
          const liked = ls.some((l) => l.user_id === userId);
          const rep = m.reply_to ? byId.get(m.reply_to) : null;
          if (m.deleted) return before.length ? <div key={m.id}>{before.map(c => <CallRow key={c.id} c={c} />)}</div> : null;
          const prev = arr.slice(0, i).reverse().find((x) => !x.deleted);
          const next = arr.slice(i + 1).find((x) => !x.deleted);
          const lastOfGroup = !next || next.sender_id !== m.sender_id || needsStamp(m.created_at, next.created_at);
          const shared = /exgame\.app\/stiri\/(story|postare)\//.test(m.body);
          const music = /exgame\.app\/piesa\//.test(m.body);
          const clock = new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          return (
            <div key={m.id}>{before.map(c => <CallRow key={c.id} c={c} />)}
            {needsStamp(prev?.created_at, m.created_at) && <ChatStamp iso={m.created_at} />}
            <SwipeReplyRow mine={mine} onReply={p?.allowed ? () => { setEditing(null); setReplyTo(m); input.current?.focus(); } : undefined}>
              {!mine && <span className="chat-row-avatar">{lastOfGroup && (
                <button type="button" aria-label={nick(m.sender_id)} onClick={() => profile.open({ userId: m.sender_id, nickname: nick(m.sender_id) })}>
                  <StoredAvatar bucket="avatars" path={p?.avatar ?? null} fallback={nick(m.sender_id).slice(0, 2)} className="h-7 w-7 !rounded-full" />
                </button>
              )}</span>}
              <div className="chat-stack dm-bubble" {...press(m.id)} onClick={() => tap(m.id)}>
                {m.edited_at && <span className="chat-edited">{w.edited}</span>}
                {rep && <ChatReplyQuote label={replyLabel(lang === "ru", mine, rep.sender_id === userId, nick(rep.sender_id))}
                  path={rep.deleted ? null : rep.image_path} text={rep.deleted ? "…" : rep.body.slice(0, 120)} onOpen={() => setViewer(rep)} />}
                {m.image_path && (isChatVoice(m.image_path) ? <VoiceBubble path={m.image_path} ms={m.voice_ms} wave={m.voice_wave} /> : <ChatMedia path={m.image_path} onOpen={() => setViewer(m)} />)}
                {shared ? <SharedSocialCard body={m.body} /> : music ? <div className="chat-pill"><SharedMusicCard body={m.body} /></div> : !m.body ? null : emojiOnly(m.body) ? <p className="chat-emoji">{m.body}</p> : <p className="chat-pill">{m.body}</p>}
                {!!ls.length && <span className="chat-heart">❤️{ls.length > 1 ? ` ${ls.length}` : ""}</span>}
                <ChatMessageMenu open={menu === m.id} onOpenChange={(on) => setMenu(on ? m.id : null)} onReport={() => setReport({id:m.sender_id,kind:"dm",message:m.id})} time={clock} mine={mine} canEdit={mine && !!m.body && !shared && !music}
                  onLike={() => like(m.id)} onReply={() => { setEditing(null); setReplyTo(m); input.current?.focus(); }}
                  onEdit={() => { setReplyTo(null); setEditing(m); setBody(m.body); input.current?.focus(); }}
                  onDelete={async () => { const { error } = await supabase.rpc("dm_delete", { _id: m.id }); if (error) toast.error(w.error); refresh(); }} />
                {liked && <span className="sr-only">{w.like}</span>}
              </div>
            </SwipeReplyRow></div>
          );
        })}
        {(() => { const ms = msgs.data?.list ?? []; const lastAt = ms.length ? ms[ms.length - 1]!.created_at : ''; return callLog.filter(c => c.at > lastAt).sort((a, b) => a.at.localeCompare(b.at)).map(c => <CallRow key={c.id} c={c} />); })()}
        {(() => {
          const list = msgs.data?.list.filter((m) => !m.deleted) ?? [];
          const last = list[list.length - 1];
          if (!last || last.sender_id !== userId) return null;
          const label = last.read_at
            ? (Date.now() - new Date(last.read_at).getTime() < 60000 ? "Văzut acum" : `Văzut acum ${ago(last.read_at, false)}`)
            : "Trimis";
          return <p className="pr-1 pt-1 text-right text-xs text-muted-foreground">{label}</p>;
        })()}
        {pending && <div className="chat-row mine"><div className="chat-stack"><MediaTile url={pending.url} video pct={pending.pct} label={lang === "ru" ? "Видео загружается" : "Videoclipul se încarcă"} /></div></div>}
        {peerTyping && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-2xl border border-border bg-card px-3 py-2 tracking-widest animate-pulse">•••</span>
            {p?.nickname ?? "EX"} scrie…
          </div>
        )}
        <div ref={end} />
      </main>
      <footer className="shrink-0 border-t border-border bg-background/95 px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2">
        {(replyTo || editing) && (
          <div className="-mx-3 -mt-2 mb-2">
            <ChatReplyBar title={editing ? w.editing : `${w.replying} ${nick(replyTo?.sender_id ?? "")}`} text={(editing ?? replyTo)?.body.slice(0, 80) ?? ""} path={editing ? null : replyTo?.image_path}
              onCancel={() => { setReplyTo(null); if (editing) { setEditing(null); setBody(""); } }} />
          </div>
        )}
        {p && !p.allowed && !editing ? (
          <p className="py-2 text-center text-sm text-muted-foreground">{w.locked}</p>
        ) : (
          <ChatComposer value={body} onChange={onType} onSend={() => void send()} onPhoto={editing ? undefined : f => void onPhoto(f)} onVoice={editing ? undefined : async (clip) => { await onVoice(clip); }} fieldRef={input} allowVideo uploadProgress={uploadProgress} disabled={busy} />
        )}
      </footer>
      <ChatReportDialog target={report} onClose={() => setReport(null)} />
      {viewer?.image_path && (
        <ChatMediaViewer path={viewer.image_path} onClose={() => setViewer(null)}
          name={viewer.sender_id === userId ? (lang === "ru" ? "Ты" : "Tu") : nick(viewer.sender_id)} when={ago(viewer.created_at, lang === "ru")}
          avatar={<StoredAvatar bucket="avatars" path={viewer.sender_id === userId ? me?.avatar_url ?? null : p?.avatar ?? null} fallback={nick(viewer.sender_id).slice(0, 2)} className="h-11 w-11 !rounded-full" />}
          {...(p?.allowed ? { onReply: async (text: string) => {
            const { error } = await supabase.rpc("dm_send", { _to: peerId, _body: text, _reply: viewer.id });
            if (error) { toast.error(w.error); return false; }
            void refresh(); qc.invalidateQueries({ queryKey: ["dm-inbox"] });
            return true;
          }, onReplyVoice: (clip: VoiceClip) => onVoice(clip, viewer.id) } : {})} />
      )}
      {profile.node}
    </div>
  );
}

/** Chat button for any player: opens the private conversation. */
export function DmButton({ userId, className }: { userId: string; className?: string }) {
  return (
    <Link to="/mesaje" search={{ dm: userId }} className={className ?? "text-xs text-secondary"}>
      💬
    </Link>
  );
}
