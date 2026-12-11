import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, ArrowUpRight, Play, Camera, Download, FileText, Home, Image as ImageIcon, Images, Archive, MoreHorizontal, Paperclip, Plus, Search, SquarePen, X } from 'lucide-react';
import { toast } from 'sonner';
import { siDiscord, siFacebook, siGoogle, siInstagram, siTelegram, siTiktok, siTwitch, siWhatsapp, siX, siYoutube } from 'simple-icons';
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { PromptInput, PromptInputButton, PromptInputFooter, PromptInputHeader, PromptInputSubmit, PromptInputTextarea } from '@/components/ai-elements/prompt-input';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { prepareImage, uploadImage, useSignedUrl } from '@/lib/storage';
import { useChatViewport } from '@/components/exg/ChatComposer';
import { aiActions, aiFilms, aiPoster, aiPosterLookup, type AiFilm, aiPlatform, aiShownBody, aiVideos, AI_FALLBACK_IDEAS, AI_ATTACH_MAX, AI_BUCKET, AI_ERRORS, AI_FILE_MAX, AI_TEXT_MAX, fileType, parseAttachments, readEvents, type AiAttachment, type AiMessage, type AiThread } from '@/lib/ex-ai';
import { AiThreadMenu } from './AiThreadMenu';
import { AiCopyButton } from './AiCopyButton';
import { AiLikeButton, AiThanks } from './AiLikeButton';
import { AiTopicCard } from './AiTopicCard';
import { aiTopicOf } from '@/lib/ex-ai-topics';
import { visibleAiThreads } from '@/lib/ex-ai';
import { aiIdeaBrand, aiIdeaCards, aiIdeaSets, aiInterests, aiPhoneName } from '@/lib/ex-ai-ideas';
import face from '@/assets/ex-ai-logo.webp.asset.json';
import freefireMark from '@/assets/freefire-mark.webp.asset.json';
import { AiVideoFavorite } from './AiVideoFavorite';
import { setVoiceChat, useVoiceLive } from '@/lib/ex-ai-voice-bridge';
import { saveAiPicture } from '@/lib/ex-ai-save';
import { aiVideoTracks } from '@/lib/ex-ai';
import type { VoiceSavedMessage } from '@/lib/ex-ai-voice';
import { ExSearch } from './ExSearch';
import { useSideSwipe } from './use-side-swipe';

/** Official brand glyphs for the platforms a shortcut can open. */
const BRAND_MARKS: Record<string, string> = { instagram: siInstagram.path, youtube: siYoutube.path, tiktok: siTiktok.path, facebook: siFacebook.path, telegram: siTelegram.path, whatsapp: siWhatsapp.path, x: siX.path, discord: siDiscord.path, twitch: siTwitch.path, google: siGoogle.path };
function BrandMark({ platform, app }: { platform: string; app: boolean }) {
  const path = BRAND_MARKS[platform.toLowerCase()];
  return <span className="exai-go-mark" aria-hidden="true">{app ? <img src="/icon-192.png" alt="" width={40} height={40} /> : path ? <svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg> : platform.slice(0, 1)}</span>;
}

/** Start-card badge: the official logo of the platform the idea searches on, otherwise its own symbol. */
function IdeaMark({ brand, icon }: { brand: string | null; icon: string }) {
  const path = brand ? BRAND_MARKS[brand] : undefined;
  return <span className="exai-idea-mark" aria-hidden="true">{brand === 'freefire' ? <img src={freefireMark.url} alt="" width={50} height={50} /> : path ? <svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg> : icon}</span>;
}

/** One recommended film with its poster, looked up once and kept; the title card stands in when no poster is found. */
function AiFilmCard({ film }: { film: AiFilm }) {
  const poster = useQuery({
    queryKey: ['ex-ai-poster', film.title, film.year],
    staleTime: Infinity, gcTime: Infinity, retry: 1,
    queryFn: async ({ signal }) => { const reply = await fetch(aiPosterLookup(film), { signal }); if (!reply.ok) throw new Error('poster'); return aiPoster(await reply.json()); },
  });
  return <a className="exai-film" href={`https://www.google.com/search?q=${encodeURIComponent(`${film.title} ${film.year}`)}`} target="_blank" rel="noopener noreferrer">
    <span className="exai-film-art" data-loading={poster.isPending || undefined}>{poster.data ? <img src={poster.data} alt="" loading="lazy" width={240} height={360} referrerPolicy="no-referrer" /> : <span aria-hidden="true">🎬</span>}</span>
    <strong>{film.title}</strong><small>{film.year}</small>
  </a>;
}

/** Posters of the films, series or anime an answer recommends, in one swipeable row. */
function AiFilms({ body }: { body: string }) {
  const films = useMemo(() => aiFilms(body), [body]);
  if (!films.length) return null;
  return <div className="exai-films">{films.map((film) => <AiFilmCard key={`${film.title}-${film.year}`} film={film} />)}</div>;
}

/** One-tap buttons for the platform and app links an answer contains. */
function AiShortcuts({ body, ru }: { body: string; ru: boolean }) {
  // A video already playable in the chat gets no second button.
  const actions = useMemo(() => aiActions(body, ru).filter((action) => action.kind === 'app' || !aiVideos(action.target).length), [body, ru]);
  if (!actions.length) return null;
  const open = ru ? 'Открыть' : 'Deschide';
  return <div className="exai-actions-row" role="group" aria-label={ru ? 'Быстрые переходы' : 'Deschidere rapidă'}>
    {actions.map((action) => {
      const inner = <><BrandMark platform={action.platform} app={action.kind === 'app'} /><span className="exai-go-text"><strong>{open} {action.kind === 'app' ? action.label : action.platform}</strong>{action.kind === 'web' && action.label && <small>{action.label}</small>}</span><ArrowUpRight aria-hidden="true" /></>;
      return action.kind === 'app'
        ? <Link key={action.target} to={action.target} className="exai-go" data-platform="app">{inner}</Link>
        : <a key={action.target} href={action.target} target="_blank" rel="noopener noreferrer" className="exai-go" data-platform={action.platform.toLowerCase()}>{inner}</a>;
    })}
  </div>;
}

/** Links inside an answer carry the real logo of the platform they open. */
function AiLink({ href, children }: { href?: string | undefined; children?: ReactNode | undefined }) {
  const safe = href && /^(https:\/\/|mailto:)/i.test(href) ? href : undefined;
  if (!safe) return <span>{children}</span>;
  const platform = aiPlatform(safe)?.toLowerCase();
  const path = platform ? BRAND_MARKS[platform] : undefined;
  return <a href={safe} target="_blank" rel="noopener noreferrer" className="exai-link" data-platform={platform}>
    {path && <span className="exai-link-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg></span>}{children}
  </a>;
}
const AI_MARKDOWN = { a: AiLink };

/** YouTube videos from an answer, watched in the chat; the player loads only after a tap. */
function AiVideos({ body, ru }: { body: string; ru: boolean }) {
  const tracks = useMemo(() => aiVideoTracks(body), [body]);
  const [playing, setPlaying] = useState<string | null>(null);
  if (!tracks.length) return null;
  return <div className="exai-videos">
    {tracks.map((track) => <div key={track.videoId} className="exai-video-card">
      {playing === track.videoId
      ? <div className="exai-video"><iframe src={`https://www.youtube-nocookie.com/embed/${track.videoId}?autoplay=1&playsinline=1&rel=0`} title="YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
      : <button type="button" className="exai-video" onClick={() => setPlaying(track.videoId)} aria-label={ru ? 'Смотреть видео здесь' : 'Vezi videoclipul aici'}>
        <img src={`https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`} alt="" loading="lazy" width={480} height={360} />
        <span className="exai-video-play" aria-hidden="true"><Play /></span>
      </button>}
      <AiVideoFavorite track={track} ru={ru} />
    </div>)}
  </div>;
}

type Draft = { id: string; name: string; kind: 'image' | 'file'; preview: string | null; attachment: AiAttachment | null };
type Status = 'ready' | 'submitted' | 'streaming';

const threadsKey = (userId: string) => ['ai-threads', userId] as const;

function AiImage({ file, onOpen, label }: { file: AiAttachment; onOpen: (path: string) => void; label: string }) {
  const url = useSignedUrl(AI_BUCKET, file.path);
  return <button type="button" className="exai-image" aria-label={label} onClick={() => onOpen(file.path)}>
    {url ? <img src={url} alt={file.prompt ?? file.name} loading="lazy" /> : <span className="exai-image-wait" />}
  </button>;
}

function Viewer({ path, ru, onClose }: { path: string; ru: boolean; onClose: () => void }) {
  const url = useSignedUrl(AI_BUCKET, path);
  const save = async () => { if (url) await saveAiPicture(url); };
  return <div className="exai-viewer" role="dialog" aria-modal="true" aria-label={ru ? 'Изображение' : 'Imagine'} onClick={onClose}>
    {url && <img src={url} alt="" onClick={(e) => e.stopPropagation()} />}
    <div className="exai-viewer-bar" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="exai-round" aria-label={ru ? 'Сохранить' : 'Salvează'} onClick={() => void save()}><Download /></button>
      <button type="button" className="exai-round" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={onClose}><X /></button>
    </div>
  </div>;
}

/** The EX AI chat: full-screen, with saved conversations, attachments and pictures made in the chat. */
export function ExAiPage({ userId, threadId }: { userId: string; threadId: string | null }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const { profile } = useAuth();
  const go = useNavigate();
  const cache = useQueryClient();
  useChatViewport();

  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<Status>('ready');
  const [drawing, setDrawing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [focused, setFocused] = useState(false);
  const [next, setNext] = useState<string[]>([]);
  const [menu, setMenu] = useState(false);
  const [side, setSide] = useState(false);
  const [view, setView] = useState<'chat' | 'images'>('chat');
  const [viewer, setViewer] = useState<string | null>(null);
  const [find, setFind] = useState<string | null>(null);
  const [rowMenu, setRowMenu] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const [lockedThread, setLockedThread] = useState<AiThread | null>(null);
  const [accessVersion, setAccessVersion] = useState(0);
  const [ideaTurn, setIdeaTurn] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  // What the player asked before and the phone FF SENSI detected shape the start cards.
  const taste = useQuery({
    queryKey: ['ex-ai-taste', userId],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [asked, sensi] = await Promise.all([
        supabase.from('ai_messages').select('body').eq('role', 'user').order('created_at', { ascending: false }).limit(80),
        supabase.from('sensi_profiles').select('data').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      const sensiData = sensi.data?.data as { device?: unknown } | null | undefined;
      return { interests: aiInterests((asked.data ?? []).map((row) => row.body)), device: sensiData?.device ?? null };
    },
  });

  const field = useRef<HTMLTextAreaElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const live = useRef<string | null>(null);
  const active = useRef<string | null>(threadId);
  const abort = useRef<AbortController | null>(null);
  const busy = status !== 'ready';

  const threads = useQuery({
    queryKey: threadsKey(userId),
    queryFn: async (): Promise<AiThread[]> => {
      const { data, error } = await supabase.from('ai_threads').select('id, title, pinned, archived, locked, updated_at').order('updated_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
  const gallery = useQuery({
    queryKey: ['ai-gallery', userId],
    enabled: view === 'images',
    queryFn: async (): Promise<AiAttachment[]> => {
      const { data, error } = await supabase.from('ai_messages').select('attachments').eq('role', 'assistant').neq('attachments', '[]').order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data.flatMap((row) => parseAttachments(row.attachments, userId).filter((f) => f.generated));
    },
  });

  // A conversation opened from the list is read from the database; the one being answered right now is already on screen.
  useEffect(() => {
    active.current = threadId;
    if (threadId && threadId === live.current) return;
    live.current = null;
    abort.current?.abort();
    setMessages([]); setStatus('ready'); setDrawing(false); setNext([]);
    if (!threadId) { setLoading(false); return; }
    let alive = true;
    setLoading(true);
    void (async () => {
      const { data: access, error: accessError } = await supabase.rpc('ai_thread_code', { p_thread: threadId, p_action: 'status' });
      if (!alive) return;
      if (accessError || access !== 'open') {
        setLoading(false);
        const { data: target } = await supabase.from('ai_threads').select('id, title, pinned, archived, locked, updated_at').eq('id', threadId).maybeSingle();
        if (alive && target) setLockedThread(target);
        return;
      }
      return supabase.from('ai_messages').select('id, role, body, attachments, created_at, liked').eq('thread_id', threadId).order('created_at').limit(400).then(({ data, error }) => {
      if (!alive) return;
      setLoading(false);
      if (error) { toast.error(ru ? 'Не удалось открыть чат.' : 'Conversația nu a putut fi deschisă.'); return; }
      if (!data.length) { void go({ to: '/ai', replace: true }); return; }
      setMessages(data.map((row) => { const topic = aiTopicOf(row.attachments); return { id: row.id, role: row.role === 'assistant' ? 'assistant' as const : 'user' as const, body: row.body, attachments: parseAttachments(row.attachments, userId), created_at: row.created_at, liked: row.liked, ...(topic ? { topic } : {}) }; }));
    });
    })();
    return () => { alive = false; };
  }, [threadId, userId, go, ru, accessVersion]);

  useEffect(() => () => { abort.current?.abort(); if (active.current) void supabase.rpc('ai_thread_code', { p_thread: active.current, p_action: 'close' }); }, []);

  const addFiles = useCallback(async (list: File[]) => {
    for (const file of list) {
      const image = file.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(file.name);
      const type = image ? null : fileType(file.name);
      if (!image && (!type || file.size > AI_FILE_MAX)) { toast.error(ru ? 'Можно прикрепить фото, PDF или текстовый файл до 8 МБ.' : 'Poți atașa poze, PDF sau fișiere text de cel mult 8 MB.'); continue; }
      const id = crypto.randomUUID();
      const draft: Draft = { id, name: file.name, kind: image ? 'image' : 'file', preview: image ? URL.createObjectURL(file) : null, attachment: null };
      let full = false;
      setDrafts((old) => { if (old.length >= AI_ATTACH_MAX) { full = true; return old; } return [...old, draft]; });
      if (full) { toast.error(ru ? `Не больше ${AI_ATTACH_MAX} файлов в сообщении.` : `Cel mult ${AI_ATTACH_MAX} fișiere într-un mesaj.`); break; }
      let path: string | null = null, mime = 'image/jpeg';
      if (image) {
        const blob = await prepareImage(file, 6, 1600);
        if (blob) { mime = blob.type; path = await uploadImage(AI_BUCKET, userId, blob); }
      } else if (type) {
        mime = type.mime; path = `${userId}/${crypto.randomUUID()}.${type.ext}`;
        const { error } = await supabase.storage.from(AI_BUCKET).upload(path, file, { contentType: type.mime });
        if (error) path = null;
      }
      if (!path) { setDrafts((old) => old.filter((d) => d.id !== id)); toast.error(ru ? 'Файл не загрузился.' : 'Fișierul nu s-a încărcat.'); continue; }
      const attachment: AiAttachment = { kind: draft.kind, path, name: file.name.slice(0, 80), mime };
      setDrafts((old) => old.map((d) => (d.id === id ? { ...d, attachment } : d)));
    }
  }, [ru, userId]);

  const uploading = drafts.some((d) => !d.attachment);
  const canSend = !busy && !uploading && (text.trim().length > 0 || drafts.length > 0);

  const send = useCallback(async (override?: string) => {
    const body = (override ?? text).trim().slice(0, AI_TEXT_MAX);
    const attachments = drafts.flatMap((d) => (d.attachment ? [d.attachment] : []));
    if (busy || uploading || (!body && !attachments.length)) return;
    const stamp = new Date().toISOString();
    setMessages((old) => [...old, { id: `local-${stamp}`, role: 'user', body, attachments, created_at: stamp }]);
    setText(''); setDrafts([]); setMenu(false); setNext([]); setStatus('submitted');
    const control = new AbortController();
    abort.current = control;
    const answer = `draft-${stamp}`;
    const patch = (change: (message: AiMessage) => AiMessage) => setMessages((old) => {
      const at = old.findIndex((m) => m.id === answer);
      if (at < 0) return [...old, change({ id: answer, role: 'assistant', body: '', attachments: [], created_at: new Date().toISOString() })];
      return old.map((m, i) => (i === at ? change(m) : m));
    });
    const failed = (code: keyof typeof AI_ERRORS) => patch((m) => ({ ...m, body: m.body || AI_ERRORS[code][ru ? 1 : 0] }));
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch('/api/ai-chat', {
        method: 'POST', signal: control.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
        body: JSON.stringify({ threadId: active.current, text: body, attachments, lang }),
      });
      if (!response.ok || !response.body) { failed('failed'); return; }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const read = readEvents(buffer + decoder.decode(value, { stream: true }));
        buffer = read.rest;
        for (const event of read.events) {
          if (event.t === 'thread') {
            if (!active.current) { live.current = event.id; active.current = event.id; void go({ to: '/ai/$threadId', params: { threadId: event.id }, replace: true }); }
            void cache.invalidateQueries({ queryKey: threadsKey(userId) });
          } else if (event.t === 'delta') { setStatus('streaming'); setSearching(false); patch((m) => ({ ...m, body: m.body + event.text })); }
          else if (event.t === 'drawing') { setStatus('streaming'); setDrawing(true); }
          else if (event.t === 'searching') { setStatus('streaming'); setSearching(true); }
          else if (event.t === 'image') { setDrawing(false); patch((m) => ({ ...m, attachments: [...m.attachments, event.attachment] })); }
          else if (event.t === 'done') patch((m) => ({ ...m, body: event.body }));
          else if (event.t === 'ideas') setNext(event.items.filter((item) => typeof item === 'string' && item.trim()).slice(0, 3));
          else if (event.t === 'error') failed(event.code);
        }
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) failed('failed');
    } finally {
      if (abort.current === control) { abort.current = null; setStatus('ready'); setDrawing(false); setSearching(false); }
      void cache.invalidateQueries({ queryKey: threadsKey(userId) });
      void cache.invalidateQueries({ queryKey: ['ai-gallery', userId] });
      field.current?.focus({ preventScroll: true });
    }
  }, [text, drafts, busy, uploading, ru, lang, go, cache, userId]);

  /** Spoken turns stored by the voice page join the open conversation, without touching an answer still being written. */
  const voiceSaved = useCallback((id: string, rows: VoiceSavedMessage[]) => {
    void cache.invalidateQueries({ queryKey: threadsKey(userId) });
    if (rows.some((row) => row.attachments?.length)) void cache.invalidateQueries({ queryKey: ['ai-gallery', userId] });
    if (active.current && active.current !== id) return;
    if (!active.current) { live.current = id; active.current = id; void go({ to: '/ai/$threadId', params: { threadId: id }, replace: true }); }
    setMessages((old) => [...old, ...rows.filter((row) => !old.some((item) => item.id === row.id)).map((row) => ({ id: row.id, role: row.role, body: row.body, attachments: row.attachments ?? [], created_at: row.created_at }))]);
  }, [cache, go, userId]);

  // The voice call lives above the pages; it learns here which conversation is open and where saved turns go.
  const voiceThread = lockedThread ? null : threadId;
  const voiceLauncher = !side && !viewer && !rowMenu && !lockedThread && !searchOpen;
  useEffect(() => { setVoiceChat({ threadId: voiceThread, launcher: voiceLauncher, onSaved: voiceSaved }); }, [voiceThread, voiceLauncher, voiceSaved]);
  useEffect(() => () => setVoiceChat(null), []);
  const voiceLive = useVoiceLive();
  const speaking = voiceLive && !lockedThread && voiceLive.threadId === (threadId ?? null) ? voiceLive : null;

  const openThread = (id: string | null) => {
    setSide(false); setView('chat'); setRowMenu(null); setLockedThread(null); setFind(null);
    if (threadId && id !== threadId) void supabase.rpc('ai_thread_code', { p_thread: threadId, p_action: 'close' });
    if (id === threadId) return;
    live.current = null;
    void (id ? go({ to: '/ai/$threadId', params: { threadId: id } }) : go({ to: '/ai' }));
  };
  const shown = useMemo(() => visibleAiThreads(threads.data ?? [], archived, find ?? ''), [threads.data, archived, find]);
  const pinned = shown.filter((t) => t.pinned), rest = shown.filter((t) => !t.pinned);

  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const list = Array.from(event.clipboardData.files);
    if (list.length) { event.preventDefault(); void addFiles(list); }
  };
  const pick = (input: HTMLInputElement | null) => { setMenu(false); input?.click(); };
  const picked = (input: HTMLInputElement) => { setMenu(false); const list = Array.from(input.files ?? []); input.value = ''; if (list.length) void addFiles(list); };

  const name = profile?.ff_nickname?.trim();
  const open = focused || text.length > 0 || drafts.length > 0 || busy;
  const empty = !messages.length && !loading && !busy && !speaking;
  const answered = !busy && !loading && !text && !drafts.length && messages.at(-1)?.role === 'assistant';
  const followUps = answered ? (next.length ? next : AI_FALLBACK_IDEAS[ru ? 1 : 0] ?? []) : [];
  const ideaSets = useMemo(() => aiIdeaSets(aiIdeaCards(ru, aiPhoneName(taste.data?.device)), taste.data?.interests ?? []), [ru, taste.data]);
  const ideas = ideaSets.length ? ideaSets[ideaTurn % ideaSets.length]! : [];
  const rotate = empty && !open && view === 'chat' && ideaSets.length > 1;
  useEffect(() => {
    if (!rotate) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') setIdeaTurn((turn) => turn + 1); }, 2000);
    return () => window.clearInterval(timer);
  }, [rotate]);
  const row = (thread: AiThread) => <li key={thread.id} className="exai-thread" data-active={thread.id === threadId}>
    <button type="button" className="exai-thread-open" onClick={() => openThread(thread.id)}>{thread.title || (ru ? 'Новый чат' : 'Chat nou')}</button>
    <button type="button" className="exai-thread-more" aria-label={ru ? 'Действия' : 'Acțiuni'} aria-expanded={rowMenu === thread.id} onClick={() => setRowMenu(thread.id)}><MoreHorizontal /></button>
  </li>;

  // Sideways swipes belong to this page, so the browser must not treat them as its own back/forward gesture.
  useEffect(() => {
    const root = document.documentElement; const before = root.style.overscrollBehaviorX;
    root.style.overscrollBehaviorX = 'none';
    return () => { root.style.overscrollBehaviorX = before; };
  }, []);
  // A swipe to the left over the chat opens EX Search; the chat stays as it is underneath.
  const swipe = useSideSwipe((to) => { if (to === 'left' && !searchOpen && !side && !viewer && !rowMenu && !menu && !lockedThread) setSearchOpen(true); });

  return <div className="exai" lang={lang} {...swipe}>
    <header className="exai-top">
      <button type="button" className="exai-round" aria-label={ru ? 'Чаты' : 'Conversații'} onClick={() => { setMenu(false); setSide(true); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M4 15h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
      {view === 'images' && <h1 className="exai-title">{ru ? 'Изображения' : 'Imagini'}</h1>}
      <div className="exai-top-actions"><button type="button" className="exai-round" aria-label={ru ? 'Выйти из EX AI' : 'Ieși din EX AI'} onClick={() => void go({ to: '/' })}><X /></button></div>
    </header>

    {view === 'images' ? <div className="exai-gallery">
      {gallery.data?.length ? <div className="exai-gallery-grid">{gallery.data.map((file) => <AiImage key={file.path} file={file} onOpen={setViewer} label={ru ? 'Открыть изображение' : 'Deschide imaginea'} />)}</div>
        : <p className="exai-note">{gallery.isLoading ? (ru ? 'Загрузка…' : 'Se încarcă…') : gallery.isError ? (ru ? 'Не удалось загрузить изображения.' : 'Imaginile nu au putut fi încărcate.') : (ru ? 'Здесь появятся картинки, созданные в чате.' : 'Aici apar imaginile create în chat.')}</p>}
    </div> : empty ? <div className="exai-empty">
      <img src={face.url} alt="EX AI" width={720} height={252} className="exai-face" />
      <h1>{ru ? `Привет${name ? `, ${name}` : ''}! 👋` : `Salut${name ? `, ${name}` : ''}! 👋`}</h1>
      <p>{ru ? 'Чем могу помочь?' : 'Cu ce te pot ajuta?'}</p>
      {!open && <ul className="exai-ideas" key={ideaTurn % Math.max(1, ideaSets.length)} aria-live="polite">{ideas.map(({ icon, title, hint, prompt, topic }, index) => <li key={title} style={{ animationDelay: `${index * 90}ms` }}><button type="button" data-platform={aiIdeaBrand({ topic, prompt }) ?? 'chat'} onClick={() => { if (prompt) setText(prompt); else setMenu(true); field.current?.focus(); }}><IdeaMark brand={aiIdeaBrand({ topic, prompt })} icon={icon} /><span><strong>{title}</strong><small>{hint}</small></span></button></li>)}</ul>}
    </div> : <Conversation className="exai-log">
      <ConversationContent className="exai-log-content">
        {loading && <p className="exai-note">{ru ? 'Загрузка…' : 'Se încarcă…'}</p>}
        {messages.map((message) => <Message key={message.id} from={message.role}>
          {message.topic && <AiTopicCard id={message.topic} ru={ru} />}
          {message.attachments.some((f) => f.kind === 'image') && <div className="exai-images">{message.attachments.filter((f) => f.kind === 'image').map((file) => <AiImage key={file.path} file={file} onOpen={setViewer} label={ru ? 'Открыть изображение' : 'Deschide imaginea'} />)}</div>}
          {message.attachments.filter((f) => f.kind === 'file').map((file) => <span key={file.path} className="exai-file"><FileText />{file.name}</span>)}
          {message.body && <MessageContent>{message.role === 'assistant' ? <MessageResponse components={AI_MARKDOWN}>{aiShownBody(message.body)}</MessageResponse> : <span className="whitespace-pre-wrap break-words">{message.body}</span>}</MessageContent>}
          {message.role === 'assistant' && !(busy && message === messages.at(-1)) && <><AiFilms body={message.body} /><AiVideos body={message.body} ru={ru} /><AiShortcuts body={message.body} ru={ru} />{message.body.trim() && <div className="exai-actions"><AiCopyButton body={message.body} ru={ru} /><AiLikeButton id={message.id} liked={message.liked === true} ru={ru} onChange={(liked) => setMessages((list) => list.map((item) => (item.id === message.id ? { ...item, liked } : item)))} /></div>}{message.liked === true && <AiThanks id={message.id} ru={ru} />}</>}
          {message.role === 'user' && message.body.trim() && <AiCopyButton own body={message.body} ru={ru} />}
        </Message>)}
        {speaking?.turns.map((turn, index) => <Message key={`voice-${turn.id}`} from={turn.role}><MessageContent><span className="exai-voice-typing whitespace-pre-wrap break-words" data-live={index === speaking.turns.length - 1}>{turn.text}</span></MessageContent></Message>)}
        {speaking && <Message from="assistant"><Shimmer className="exai-thinking">{speaking.thinking ? (ru ? 'EX AI думает…' : 'EX AI se gândește…') : speaking.turns.at(-1)?.role === 'assistant' ? (ru ? 'EX AI говорит…' : 'EX AI vorbește…') : (ru ? 'Голосовой разговор идёт — слушаю…' : 'Conversația vocală continuă — te ascult…')}</Shimmer></Message>}
        {status === 'submitted' && <Message from="assistant"><Shimmer className="exai-thinking">{ru ? 'Думаю…' : 'Mă gândesc…'}</Shimmer></Message>}
        {searching && !drawing && <Message from="assistant"><Shimmer className="exai-thinking">{ru ? 'Ищу в интернете…' : 'Caut pe internet…'}</Shimmer></Message>}
        {drawing && <Message from="assistant"><span className="exai-image-wait exai-drawing" /><Shimmer className="exai-thinking">{ru ? 'Создаю изображение…' : 'Creez imaginea…'}</Shimmer></Message>}
      </ConversationContent>
      <ConversationScrollButton className="exai-down" aria-label={ru ? 'Вниз' : 'Jos'} />
    </Conversation>}

    {view === 'chat' && !lockedThread && <div className="exai-composer" data-open={open} data-typing={focused}>
      {followUps.length > 0 && <div className="exai-next" role="group" aria-label={ru ? 'Идеи для продолжения' : 'Idei pentru continuare'}>{followUps.map((idea) => <button key={idea} type="button" onClick={() => void send(idea)}>{idea}</button>)}</div>}
      {menu && <>
        <button type="button" className="exai-menu-shade" aria-label={ru ? 'Закрыть меню' : 'Închide meniul'} onClick={() => setMenu(false)} />
        <div className="exai-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => pick(camera.current)}><span><Camera /></span>{ru ? 'Камера' : 'Cameră'}</button>
          <button type="button" role="menuitem" onClick={() => pick(photo.current)}><span><ImageIcon /></span>{ru ? 'Фото' : 'Poze'}</button>
          <button type="button" role="menuitem" onClick={() => pick(files.current)}><span><Paperclip /></span>{ru ? 'Файлы' : 'Fișiere'}</button>
        </div>
      </>}
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={(e) => picked(e.currentTarget)} />
      <input ref={photo} hidden type="file" accept="image/*" multiple onChange={(e) => picked(e.currentTarget)} />
      <input ref={files} hidden type="file" accept=".pdf,.txt,.md,.csv,.json,.log,image/*" multiple onChange={(e) => picked(e.currentTarget)} />
      <PromptInput className="exai-form" onSubmit={() => { void send(); }} onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
        {drafts.length > 0 && <PromptInputHeader className="exai-drafts">{drafts.map((draft) => <span key={draft.id} className="exai-draft" data-wait={!draft.attachment}>
          {draft.preview ? <img src={draft.preview} alt="" /> : <FileText />}
          {!draft.preview && <em>{draft.name}</em>}
          <button type="button" aria-label={ru ? 'Убрать файл' : 'Scoate fișierul'} onClick={() => setDrafts((old) => old.filter((d) => d.id !== draft.id))}><X /></button>
        </span>)}</PromptInputHeader>}
        <PromptInputTextarea ref={field} className="exai-field" rows={1} value={text} maxLength={AI_TEXT_MAX} placeholder={ru ? 'Спросите что угодно' : 'Întreabă orice'} aria-label={ru ? 'Сообщение для EX AI' : 'Mesaj pentru EX AI'} onChange={(e) => setText(e.currentTarget.value)} onPaste={paste} />
        <PromptInputFooter className="exai-foot">
          <PromptInputButton className="exai-plus" aria-label={ru ? 'Добавить фото или файл' : 'Adaugă poze sau fișiere'} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Plus /></PromptInputButton>
          {busy ? <PromptInputSubmit className="exai-send" status={status} onStop={() => abort.current?.abort()} aria-label={ru ? 'Остановить' : 'Oprește'} />
            : (text.trim() || drafts.length > 0) && <PromptInputSubmit className="exai-send" disabled={!canSend} aria-label={ru ? 'Отправить' : 'Trimite'}><ArrowUp /></PromptInputSubmit>}
        </PromptInputFooter>
      </PromptInput>
    </div>}

    {side && <aside className="exai-side" aria-label={ru ? 'Чаты EX AI' : 'Conversațiile EX AI'}>
      <button type="button" className="exai-round exai-side-close" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => { setSide(false); setFind(null); setRowMenu(null); }}><X /></button>
      <div className="exai-side-scroll">
        <nav className="exai-side-nav">
          <button type="button" onClick={() => openThread(null)}><Home />{ru ? 'Главная' : 'Acasă'}</button>
          <button type="button" onClick={() => { setSide(false); setView('images'); }}><Images />{ru ? 'Изображения' : 'Imagini'}</button>
          <button type="button" aria-pressed={archived} onClick={() => setArchived((value) => !value)}><Archive />{archived ? (ru ? 'Все чаты' : 'Toate conversațiile') : (ru ? 'Архив' : 'Arhivate')}</button>
        </nav>
        {find !== null && <input className="exai-find" autoFocus value={find} placeholder={ru ? 'Поиск по чатам' : 'Caută în conversații'} aria-label={ru ? 'Поиск по чатам' : 'Caută în conversații'} onChange={(e) => setFind(e.currentTarget.value)} />}
        {pinned.length > 0 && <><h2>{ru ? 'Закреплено' : 'Fixate'}</h2><ul>{pinned.map(row)}</ul></>}
        <h2>{ru ? 'Чаты' : 'Conversații'}</h2>
        {rest.length > 0 ? <ul>{rest.map(row)}</ul> : <p className="exai-note">{threads.isLoading ? (ru ? 'Загрузка…' : 'Se încarcă…') : threads.isError ? (ru ? 'Чаты не загрузились.' : 'Conversațiile nu s-au încărcat.') : find ? (ru ? 'Ничего не найдено.' : 'Nimic găsit.') : pinned.length ? '' : (ru ? 'Здесь появятся твои чаты с EX AI.' : 'Aici apar conversațiile tale cu EX AI.')}</p>}
      </div>
      <div className="exai-side-bar">
        <button type="button" className="exai-new" onClick={() => openThread(null)}><SquarePen />{ru ? 'Новый чат' : 'Chat nou'}</button>
        <button type="button" className="exai-round" aria-label={ru ? 'Поиск по чатам' : 'Caută în conversații'} aria-pressed={find !== null} onClick={() => setFind(find === null ? '' : null)}><Search /></button>
      </div>
    </aside>}
    {(rowMenu || lockedThread) && <AiThreadMenu key={rowMenu ?? lockedThread?.id} thread={lockedThread ?? threads.data?.find((thread) => thread.id === rowMenu) ?? null} userId={userId} ru={ru} initialUnlock={!!lockedThread} onClose={() => { setRowMenu(null); if (lockedThread) openThread(null); }} onOpen={(id) => { setLockedThread(null); setAccessVersion((v) => v + 1); openThread(id); }} onChanged={() => { void cache.invalidateQueries({ queryKey: threadsKey(userId) }); void cache.invalidateQueries({ queryKey: ['ai-gallery', userId] }); }} onDeleted={(id) => { if (id === threadId) openThread(null); }} onProtected={(id) => { if (id === threadId) { setMessages([]); openThread(null); } }} />}
    {viewer && <Viewer path={viewer} ru={ru} onClose={() => setViewer(null)} />}
    {searchOpen && <ExSearch userId={userId} ru={ru} onClose={() => setSearchOpen(false)} onAsk={(question) => { setSearchOpen(false); setView('chat'); void send(question); }} onScan={(list) => { setSearchOpen(false); setView('chat'); setText((old) => old || (ru ? 'Что на этом фото? Найди информацию об этом.' : 'Ce este în această poză? Caută informații despre asta.')); void addFiles(list); }} />}
  </div>;
}
