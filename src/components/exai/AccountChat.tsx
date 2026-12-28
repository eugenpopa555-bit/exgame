import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CalendarCards, CalendarDue } from './CalendarPanel';
import { calendarShown } from '@/lib/exai-calendar';
import { useServerFn } from '@tanstack/react-start';
import { Archive, ArrowUp, Bookmark, Check, Clock, Share2, HardDriveDownload, Bug, Camera, CircleHelp, Download, FileText, Globe, Heart, Home, Image as ImageIcon, Images, LogOut, Mail, MessageSquareText, MoreHorizontal, Paperclip, Plus, ScrollText, Search, Settings, ShieldCheck, SquarePen, UserX, Video as VideoIcon, X } from 'lucide-react';
import { toast } from 'sonner';
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { PromptInput, PromptInputButton, PromptInputFooter, PromptInputHeader, PromptInputSubmit, PromptInputTextarea } from '@/components/ai-elements/prompt-input';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { useChatViewport } from '@/components/exg/ChatComposer';
import { prepareImage } from '@/lib/storage';
import { AI_ATTACH_MAX, AI_FALLBACK_IDEAS, AI_FILE_MAX, aiThanks, fileType, parseAttachments, readEvents, visibleAiThreads, type AiAttachment, type AiErrorCode } from '@/lib/ex-ai';
import { aiAccountIdeaCards, aiIdeaBrand, aiIdeaSets, aiInterests, aiPhoneFacts } from '@/lib/ex-ai-ideas';
import { saveAiPicture } from '@/lib/ex-ai-save';
import { createExaiTranslateRoom, exaiChat, exaiChats, exaiDeleteAccount, exaiFileUrl, exaiImageKeep, exaiImageState, exaiLike, exaiSaveVoice, exaiSignOut, prepareExaiVoice } from '@/lib/exai-account.functions';
import { askedPage } from '@/lib/ex-page';
import { CLIP_VIDEO_MAX, sharedInput } from '@/lib/exai-clip';
import { leftLabel, minutesLeft } from '@/lib/exai-image-expiry';
import { ACCOUNT_ERRORS, ACCOUNT_TEXT_MAX, ACCOUNT_VOICE_TURNS, APP_AGENT, type AccountInfo, type AccountLine, type AccountUi } from '@/lib/exai-account';
import type { GuestTurn } from '@/lib/guest-translate';
import face from '@/assets/ex-ai-logo.webp.asset.json';
import { AI_MARKDOWN, AiShortcuts, AiVideos, IdeaMark } from './AiAnswerParts';
import { useBackClose } from '@/lib/back-stack';
import { supportMail, type LangChoice } from '@/lib/exai-legal';
import { AiBooks } from './AiBooks';
import { AiDocs } from './AiDocs';
import { AiGeneratedVideo } from './AiGeneratedVideo';
import { AiGeneratedFilm } from './AiGeneratedFilm';
import { FILM_MINUTES, filmLength, hasFilm, needsFilmDuration, videoLength } from '@/lib/ex-film';
import { hasVideo, validVideoDraft, videoShownBody } from '@/lib/ex-video';
import { AiSongs } from './AiSongs';
import { AiMidis } from './AiMidi';
import { AiTrips } from './AiMap';
import { MUSIC_MIME, musicShownBody } from '@/lib/ex-music';
import { docShownBody, docWriting } from '@/lib/ex-doc';
import { midiShownBody, midiWriting } from '@/lib/ex-midi';
import { mapShownBody } from '@/lib/ex-map';
import { AiGalleries, AiMovies, AiSources, VideoFacts, useVideoFacts } from './AiLive';
import { liveShownBody, type LiveStage } from '@/lib/ex-live';
import { FaqText, LANG_CHOICES, LANG_NAMES, LEGAL_TITLE, LegalText, type LegalKind } from './ExaiLegal';
import { GlassOverlay } from './GlassOverlay';
import { AccountFeedback } from './AccountFeedback';
import type { FeedbackKind } from '@/lib/exai-feedback';
import { AiCopyButton } from './AiCopyButton';
import { AccountThreadMenu } from './AccountThreadMenu';
import { STUDIO, STUDIO_KEY, STUDIO_SENSI_PATH, studioPick } from '@/lib/ex-ai-studio';
import launcherArt from '@/assets/exai-studio/launcher.webp.asset.json';
import { StudioMenu } from './StudioMenu';
import { ToolMark } from './ToolMark';
import { parseTool, requestMode, selectedTool, toolName, type ToolId } from '@/lib/exai-tool-intent';
import type { Words } from './GuestAi';
import { offline, offlineOwner, mediaBytes, saveOfflineAnswer, type OfflineMedia, type OfflineCategory } from '@/lib/exai-offline';
import { aiDocs, docFileName } from '@/lib/ex-doc';
import { OfflinePanel } from './OfflinePanel';
import { MediaLibrary } from './MediaLibrary';
import { DownloadsCenter } from './DownloadsCenter';
import { downloads } from '@/lib/exai-download-engine';
import { exaiDownloadTicket } from '@/lib/exai-downloads.functions';
import { preserveDocuments } from '@/lib/exai-media-docs';

// The voice call and the translator are loaded apart from the chat, so the chat itself opens sooner.
const loadVoice = () => import('./GuestAi'), loadTranslate = () => import('./GuestTranslate');
const GuestVoice = lazy(() => loadVoice().then((m) => ({ default: m.GuestVoice })));
const GuestTranslate = lazy(() => loadTranslate().then((m) => ({ default: m.GuestTranslate })));

type Draft = { id: string; name: string; kind: 'image' | 'file'; preview: string | null; attachment: AiAttachment | null };
type Status = 'ready' | 'submitted' | 'streaming';
const MORE_IDEAS_EN = ['Explain it more simply', 'Give me an example', 'Tell me more'];

/** A private file of the signed-in account is shown through a short-lived address asked from the server. */
function useAccountFile(path: string | null) {
  const ask = useServerFn(exaiFileUrl);
  return useQuery({ queryKey: ['exai-file', path], enabled: !!path, staleTime: 50 * 60_000, gcTime: 55 * 60_000, retry: 1, queryFn: async () => (await ask({ data: { path: path! } })).url }).data ?? null;
}

function AccountImage({ file, onOpen, label, T }: { file: AiAttachment; onOpen: (path: string) => void; label: string; T: Words }) {
  const url = useAccountFile(file.path);
  const client = useQueryClient();
  const askState = useServerFn(exaiImageState);
  const keep = useServerFn(exaiImageKeep);
  // Only pictures EX AI generated can be temporary; the server decides, the page only shows it.
  const state = useQuery({ queryKey: ['exai-image-state', file.path], enabled: file.generated === true, staleTime: 5 * 60_000, queryFn: async () => (await askState({ data: { paths: [file.path] } })).images[0] ?? null }).data ?? null;
  const [now, setNow] = useState(() => Date.now());
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const term = state?.expiresAt ?? null;
  useEffect(() => { if (!term) return; const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, [term]);
  const left = term ? minutesLeft(term, now) : 0;
  if (state?.expired || (term && left <= 0)) return <span className="exai-image-gone" role="img" aria-label={T('Imaginea a expirat', 'Изображение удалено', 'The picture has expired')}><Clock aria-hidden="true" />{T('Imaginea a expirat', 'Срок изображения истёк', 'The picture has expired')}</span>;
  const picture = <button type="button" className="exai-image" aria-label={label} onClick={() => onOpen(file.path)}>
    {url ? <img src={url} alt={file.prompt ?? file.name} loading="lazy" /> : <span className="exai-image-wait" />}
  </button>;
  if (!term && !saved) return picture;
  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const reply = await keep({ data: { path: file.path } });
      if (!reply.ok) throw new Error('keep');
      setSaved(true);
      client.setQueryData(['exai-image-state', file.path], { path: file.path, expiresAt: null, expired: false });
      void client.invalidateQueries({ queryKey: ['exai-media'] });
      toast.success(T('Salvată în Biblioteca media, la Poze.', 'Сохранено в медиатеке, в разделе «Фото».', 'Saved to the media library, under Photos.'));
    } catch { toast.error(T('Imaginea nu a putut fi salvată. Încearcă din nou.', 'Не удалось сохранить изображение. Попробуй ещё раз.', 'The picture could not be saved. Try again.')); void client.invalidateQueries({ queryKey: ['exai-image-state', file.path] }); }
    setBusy(false);
  };
  const download = async () => {
    if (!url) return;
    // The EX AI app hands the picture to the phone browser, which downloads the original file.
    if (navigator.userAgent.includes(APP_AGENT)) { window.location.href = `${url}${url.includes('?') ? '&' : '?'}download=ex-ai.jpg`; return; }
    try { const blob = await (await fetch(url)).blob(); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'ex-ai.jpg'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 4000); }
    catch { toast.error(T('Descărcarea nu a reușit.', 'Не удалось скачать.', 'The download did not work.')); }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return <div className="exai-image-box">
    {picture}
    <div className="exai-image-bar">
      {saved ? <span className="exai-image-kept"><Check aria-hidden="true" />{T('Salvată', 'Сохранено', 'Saved')}</span> : <button type="button" disabled={busy} onClick={() => void save()}><Bookmark aria-hidden="true" />{T('Salvează', 'Сохранить', 'Save')}</button>}
      <button type="button" disabled={!url} onClick={() => void download()}><Download aria-hidden="true" />{T('Descarcă', 'Скачать', 'Download')}</button>
      {canShare && <button type="button" disabled={!url} onClick={() => { if (url) void saveAiPicture(url); }}><Share2 aria-hidden="true" />{T('Distribuie', 'Поделиться', 'Share')}</button>}
      {!saved && <span className="exai-image-left" role="timer" aria-label={T('Timp rămas până la ștergere', 'Осталось до удаления', 'Time left until removal')}><Clock aria-hidden="true" />{leftLabel(left)}</span>}
    </div>
    {!saved && <p className="exai-image-note">{T('Această imagine va fi ștearsă automat după 24 de ore dacă nu o salvezi.', 'Это изображение будет автоматически удалено через 24 часа, если его не сохранить.', 'This picture is deleted automatically after 24 hours unless you save it.')}</p>}
  </div>;
}

function AccountViewer({ path, T, onClose }: { path: string; T: Words; onClose: () => void }) {
  const url = useAccountFile(path);
  return <div className="exai-viewer" role="dialog" aria-modal="true" aria-label={T('Imagine', 'Изображение', 'Picture')} onClick={onClose}>
    {url && <img src={url} alt="" onClick={(e) => e.stopPropagation()} />}
    <div className="exai-viewer-bar" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="exai-round" aria-label={T('Salvează', 'Сохранить', 'Save')} onClick={() => { if (!url) return; /* The EX AI app has no share sheet: it hands the picture to the phone browser, which downloads it. */ if (navigator.userAgent.includes(APP_AGENT)) window.location.href = `${url}${url.includes('?') ? '&' : '?'}download=ex-ai.jpg`; else void saveAiPicture(url); }}><Download /></button>
      <button type="button" className="exai-round" aria-label={T('Închide', 'Закрыть', 'Close')} onClick={onClose}><X /></button>
    </div>
  </div>;
}

/** Everything drawn under an answer from real data: films, books, photo galleries, videos with their facts and the sources. */
function AnswerCards({ body, T, ui }: { body: string; T: Words; ui: AccountUi }) {
  const facts = useVideoFacts(body);
  return <>
    <AiTrips body={body} ui={ui} T={T} /><AiDocs body={body} T={T} /><AiMidis body={body} T={T} /><AiMovies body={body} ui={ui} T={T} /><AiBooks body={body} T={T} ui={ui} /><AiGalleries body={body} T={T} />
    <AiVideos body={body} ru={ui === 'ru'} extra={(track) => <VideoFacts id={track.videoId} title={track.title} facts={facts[track.videoId]} T={T} />} />
    <AiSources body={body} T={T} />
  </>;
}

/** The round glass button that floats over the chat; it can be dragged anywhere and remembers its place on this phone. */
function Launcher({ storeKey, top, label, hint, onOpen, bare, children }: { storeKey: string; top: number; label: string; hint: string; onOpen: () => void; bare?: boolean; children: ReactNode }) {
  const SIZE = 46;
  const clamp = (x: number, y: number) => ({ x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - SIZE - 8)), y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - SIZE - 8)) });
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const suppress = useRef(false);
  useEffect(() => {
    let start = clamp(window.innerWidth - SIZE - 16, top);
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storeKey) ?? 'null');
      if (saved && typeof saved === 'object') { const point = saved as Record<string, unknown>; if (typeof point['x'] === 'number' && typeof point['y'] === 'number') start = clamp(point['x'], point['y']); }
    } catch { /* The default place is used. */ }
    setPosition(start);
    const fit = () => setPosition((old) => (old ? clamp(old.x, old.y) : old));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [storeKey, top]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (point: { x: number; y: number }) => { try { localStorage.setItem(storeKey, JSON.stringify(point)); } catch { /* Dragging still works without storage. */ } };
  const down = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!position) return;
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, originX: position.x, originY: position.y, moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Dragging still follows the finger over the button. */ }
  };
  const move = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const dx = event.clientX - current.startX, dy = event.clientY - current.startY;
    if (!current.moved && Math.hypot(dx, dy) < 6) return;
    current.moved = true; setDragging(true);
    setPosition(clamp(current.originX + dx, current.originY + dy));
    event.preventDefault();
  };
  const up = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    suppress.current = current.moved; drag.current = null; setDragging(false);
    if (current.moved) setPosition((old) => { if (old) keep(old); return old; });
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* Already released. */ }
  };
  if (!position) return null;
  return <button type="button" className={bare ? 'exai-round exai-voice-launcher exai-studio-launcher' : 'exai-round exai-voice-launcher'} aria-label={label} title={hint} data-dragging={dragging} style={{ left: position.x, top: position.y }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDragging(false); }}
    onClick={(event) => { if (suppress.current) { suppress.current = false; event.preventDefault(); return; } onOpen(); }}>{children}</button>;
}

/**
 * The EX AI chat for a signed-in EX AI account, drawn like the chat inside the game: saved
 * conversations with pin, archive and rename, photos and files for analysis, pictures made in the
 * chat, the floating voice and translator buttons. Everything is read and written through the
 * account's own session, never through a game account.
 */
export function AccountChat({ account, ui, lang, onLang, onLeft }: { account: AccountInfo; ui: AccountUi; lang: LangChoice; onLang: (to: LangChoice) => void; onLeft: () => void }) {
  const listChats = useServerFn(exaiChats), openChat = useServerFn(exaiChat), like = useServerFn(exaiLike);
  const signOut = useServerFn(exaiSignOut), removeAccount = useServerFn(exaiDeleteAccount), saveVoice = useServerFn(exaiSaveVoice);
  const prepareVoice = useServerFn(prepareExaiVoice), createRoom = useServerFn(createExaiTranslateRoom);
  const client = useQueryClient();
  useChatViewport();
  const ru = ui === 'ru';
  const T: Words = useCallback((ro, russian, en) => (ui === 'ru' ? russian : ui === 'en' ? en : ro), [ui]);

  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AccountLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<Status>('ready');
  const [drawing, setDrawing] = useState(false);
  const [stage, setStage] = useState<LiveStage | 'watch' | null>(null);
  // The globe: the next messages are answered from a real internet search.
  const [web, setWeb] = useState(false);
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [focused, setFocused] = useState(false);
  const [next, setNext] = useState<string[]>([]);
  const [menu, setMenu] = useState(false);
  const [side, setSide] = useState(false);
  const [view, setView] = useState<'chat' | 'images' | 'downloads'>('chat');
  const [overlay, setOverlay] = useState<'voice' | 'translate' | 'studio' | null>(null);
  // Manual selection always wins. X suspends automatic selection until re-enabled.
  const [manualTool, setManualTool] = useState<ToolId | null>(null);
  const [automatic, setAutomatic] = useState(true);
  const [spoken, setSpoken] = useState('');
  useEffect(() => { try { const saved = parseTool(localStorage.getItem(STUDIO_KEY)); if (saved) setManualTool(saved); } catch { /* Universal assistant. */ } }, []);
  const intentText = overlay === 'voice' ? spoken : text || spoken;
  const tool = selectedTool(intentText, manualTool, automatic);
  const mode = requestMode(tool, intentText, manualTool);
  const navigate = useNavigate();
  const chooseMode = (id: ToolId) => {
    setManualTool(id); setOverlay(null);
    try { localStorage.setItem(STUDIO_KEY, id); } catch { /* Selection still works. */ }
    if (id === 'calendar') void navigate({ to: '/exai/calendar' });
  };
  const clearTool = () => { setManualTool(null); setAutomatic(false); setSpoken(''); try { localStorage.removeItem(STUDIO_KEY); } catch { /* Selection is cleared in memory. */ } };
  const toolBar = <div className="exai-studio-bar" onMouseDown={(event) => event.preventDefault()}>
    {(tool !== 'general' || manualTool !== null) && <span className="exai-studio-chip" key={tool} role="status" data-testid="exai-tool-chip">
      <ToolMark id={tool} /><button type="button" className="exai-studio-chip-name" onClick={() => setOverlay('studio')}>{toolName(tool, ui)}</button>
      <small>{manualTool !== null ? T('Manual', 'Вручную', 'Manual') : T('Auto', 'Авто', 'Auto')}</small>
      <button type="button" className="exai-studio-chip-x" aria-label={T('Dezactivează funcția', 'Отключить функцию', 'Disable tool')} onClick={clearTool}><X /></button>
    </span>}
    <button type="button" className="exai-auto-tool" aria-pressed={automatic} aria-label={T('Detectare automată', 'Автоопределение', 'Automatic detection')} onClick={() => { setAutomatic(!automatic); setManualTool(null); setSpoken(''); try { localStorage.removeItem(STUDIO_KEY); } catch { /* Session choice. */ } }}>{T('Auto', 'Авто', 'Auto')} {automatic ? 'ON' : 'OFF'}</button>
    {tool === 'calendar' && <button type="button" className="exai-auto-tool" onClick={() => { setOverlay(null); void navigate({ to: '/exai/calendar' }); }}>{T('Deschide calendarul', 'Открыть календарь', 'Open calendar')}</button>}
  </div>;
  const closeStudio = useCallback(() => setOverlay(null), []);
  const [viewer, setViewer] = useState<string | null>(null);
  const [help, setHelp] = useState<LegalKind | 'faq' | null>(null);
  const [feedback, setFeedback] = useState<FeedbackKind | null>(null);
  const [settings, setSettings] = useState(false);
  const [localView, setLocalView] = useState(false);
  const [localOwner, setLocalOwner] = useState('');
  const downloadTicket = useServerFn(exaiDownloadTicket);
  // Interrupted downloads continue from their saved bytes as soon as the account is restored, on any screen.
  useEffect(() => { if (localOwner) void downloads.init(localOwner, (id) => downloadTicket({ data: { id } })).catch(() => undefined); }, [localOwner, downloadTicket]);
  const [autoLocal, setAutoLocal] = useState(false);
  const [localSaving, setLocalSaving] = useState(false);
  const localQueue = useRef<Promise<void>>(Promise.resolve());
  const getLocalFile = useServerFn(exaiFileUrl);
  useEffect(() => {
    let alive = true;
    const bind = async () => {
      if (navigator.userAgent.includes(APP_AGENT) && !window.__exaiOfflineSend) return;
      const owner = await offlineOwner(account.email);
      await offline({ op: 'bind', owner }); const prefs = await offline({ op: 'prefs', owner });
      if (alive) { setLocalOwner(owner); setAutoLocal(prefs.auto === true); }
    };
    void bind().catch(() => undefined); window.addEventListener('exai-offline-ready', bind);
    return () => { alive = false; window.removeEventListener('exai-offline-ready', bind); };
  }, [account.email]);
  const [find, setFind] = useState<string | null>(null);
  const [rowMenu, setRowMenu] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const [ideaTurn, setIdeaTurn] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const clips = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const current = useRef<string | null>(null);
  current.current = chatId;
  const busy = status !== 'ready';

  useEffect(() => () => abort.current?.abort(), []);
  // Once the chat is shown and the phone is idle, the voice and translator parts are fetched so their buttons open at once.
  useEffect(() => { const timer = window.setTimeout(() => { void loadVoice().catch(() => undefined); void loadTranslate().catch(() => undefined); }, 2500); return () => window.clearTimeout(timer); }, []);
  const chats = useQuery({ queryKey: ['exai-chats'], queryFn: () => listChats(), staleTime: 30_000 });
  const refresh = () => { void client.invalidateQueries({ queryKey: ['exai-chats'] }); void client.invalidateQueries({ queryKey: ['exai-gallery'] }); void client.invalidateQueries({ queryKey: ['exai-media'] }); };

  const fresh = () => { abort.current?.abort(); abort.current = null; setStatus('ready'); setStage(null); setDrawing(false); setChatId(null); setMessages([]); setNext([]); setText(''); setSpoken(''); setDrafts([]); setMenu(false); setSide(false); setView('chat'); setRowMenu(null); setFind(null); };

  const pick = async (id: string) => {
    setSide(false); setView('chat'); setRowMenu(null); setFind(null);
    if (id === current.current) return;
    abort.current?.abort(); abort.current = null; setStatus('ready'); setStage(null); setDrawing(false);
    setNext([]); setLoading(true); setChatId(id); current.current = id; setMessages([]);
    try {
      const reply = await openChat({ data: { id } });
      if (current.current !== id) return;
      if ('error' in reply) { setChatId(null); toast.error(T('Conversația nu mai există.', 'Этот чат больше не существует.', 'This conversation no longer exists.')); void chats.refetch(); }
      else setMessages(reply.lines);
    } catch {
      if (current.current === id) { setChatId(null); toast.error(T('Conversația nu a putut fi deschisă.', 'Не удалось открыть чат.', 'The conversation could not be opened.')); }
    } finally { if (current.current === id || current.current === null) setLoading(false); }
  };

  const leave = async (remove: boolean) => {
    try {
      const reply = remove ? await removeAccount() : await signOut();
      if (!reply.ok) throw new Error('failed');
      await localQueue.current.catch(() => undefined);
      if (remove && localOwner) { await downloads.clear().catch(() => undefined); await offline({ op: 'clear', owner: localOwner }); }
      downloads.lock(); await offline({ op: 'lock' });
      fresh(); setConfirmDelete(false); setSettings(false);
      client.removeQueries({ queryKey: ['exai-calendar'] }); client.removeQueries({ queryKey: ['exai-calendar-event'] }); client.removeQueries({ queryKey: ['exai-calendar-due'] }); client.removeQueries({ queryKey: ['exai-chats'] }); client.removeQueries({ queryKey: ['exai-gallery'] }); client.removeQueries({ queryKey: ['exai-file'] }); client.removeQueries({ queryKey: ['exai-video'] }); client.removeQueries({ queryKey: ['exai-media'] });
      onLeft();
    } catch { toast.error(T('Nu a reușit. Verifică internetul și încearcă din nou.', 'Не получилось. Проверь интернет и попробуй снова.', 'That did not work. Check your internet connection and try again.')); }
  };

  const addFiles = useCallback(async (list: File[]) => {
    const refuse = () => toast.error(T('Poți atașa poze, PDF sau fișiere text de cel mult 8 MB.', 'Можно прикрепить фото, PDF или текстовый файл до 8 МБ.', 'You can attach photos, PDFs or text files of at most 8 MB.'));
    for (const file of list) {
      const image = file.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(file.name);
      const clip = !image && (file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name));
      if (clip && file.size > CLIP_VIDEO_MAX) { toast.error(T('Videoclipul trebuie să aibă cel mult 24 MB. Scurtează-l sau trimite-l la o calitate mai mică.', 'Видео должно быть не больше 24 МБ. Обрежь его или отправь в меньшем качестве.', 'The video must be at most 24 MB. Trim it or send it at a lower quality.')); continue; }
      const type = image || clip ? null : fileType(file.name);
      if (!image && !clip && (!type || file.size > AI_FILE_MAX)) { refuse(); continue; }
      const id = crypto.randomUUID();
      const draft: Draft = { id, name: file.name, kind: image ? 'image' : 'file', preview: image ? URL.createObjectURL(file) : null, attachment: null };
      let full = false;
      setDrafts((old) => { if (old.length >= AI_ATTACH_MAX) { full = true; return old; } return [...old, draft]; });
      if (full) { toast.error(T(`Cel mult ${AI_ATTACH_MAX} fișiere într-un mesaj.`, `Не больше ${AI_ATTACH_MAX} файлов в сообщении.`, `At most ${AI_ATTACH_MAX} files in one message.`)); break; }
      // Photos are made smaller on the phone first; the server then checks what the file really is.
      const blob: Blob | null = image ? await prepareImage(file, 6, 1600) : file;
      let attachment: AiAttachment | null = null;
      if (blob) {
        try {
          const reply = await fetch('/api/ex-ai-account-file', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': blob.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name.slice(0, 80)) }, body: blob });
          if (reply.ok) attachment = parseAttachments([(await reply.json() as { attachment?: unknown }).attachment])[0] ?? null;
        } catch { /* Reported below. */ }
      }
      if (!attachment) { setDrafts((old) => old.filter((d) => d.id !== id)); toast.error(T('Fișierul nu s-a încărcat.', 'Файл не загрузился.', 'The file did not upload.')); continue; }
      const stored = attachment;
      setDrafts((old) => old.map((d) => (d.id === id ? { ...d, attachment: stored } : d)));
    }
  }, [ui]); // eslint-disable-line react-hooks/exhaustive-deps

  // The EX AI app's website window: "Ask AI about this page" attaches the page's text, which the person agreed to send.
  useEffect(() => {
    const app = window as { __exaiAskPage?: (page: unknown) => boolean };
    app.__exaiAskPage = (input) => {
      const page = askedPage(input);
      if (!page) return false;
      void addFiles([new File([page.body], page.name, { type: 'text/plain' })]);
      setText((old) => old || T(`Rezumă pagina aceasta: ${page.title}`, `Кратко перескажи эту страницу: ${page.title}`, `Summarise this page: ${page.title}`).slice(0, 300));
      return true;
    };
    return () => { delete app.__exaiAskPage; };
  }, [addFiles]); // eslint-disable-line react-hooks/exhaustive-deps

  // The phone's Share menu ("Distribuie → EX AI"): a link lands in the message field, a video file is attached. Nothing is sent until the person presses send.
  useEffect(() => {
    const app = window as { __exaiShare?: (shared: unknown) => boolean };
    app.__exaiShare = (input) => {
      const shared = sharedInput(input);
      if (!shared) return false;
      setView('chat'); setSide(false); setMenu(false);
      if (shared.text) setText((old) => (old.trim() ? old : shared.text.slice(0, ACCOUNT_TEXT_MAX)));
      const file = shared.file;
      if (file) void fetch(file.url).then((reply) => (reply.ok ? reply.blob() : Promise.reject(new Error('share')))).then((blob) => addFiles([new File([blob], file.name, { type: blob.type || 'video/mp4' })])).catch(() => toast.error(T('Videoclipul distribuit nu a putut fi citit. Atașează-l din + → Video.', 'Не удалось прочитать видео. Прикрепи его через + → Видео.', 'The shared video could not be read. Attach it from + → Video.')));
      return true;
    };
    return () => { delete app.__exaiShare; };
  }, [addFiles]); // eslint-disable-line react-hooks/exhaustive-deps
  const uploading = drafts.some((d) => !d.attachment);
  const canSend = !busy && !uploading && (text.trim().length > 0 || drafts.length > 0);

  const send = useCallback(async (preset?: string, filmChoice = false) => {
    const body = (preset ?? text).trim().slice(0, ACCOUNT_TEXT_MAX);
    const attachments = drafts.flatMap((d) => (d.attachment ? [d.attachment] : []));
    if (abort.current || uploading || (!body && !attachments.length)) return;
    const sendingTool = selectedTool(body, manualTool, automatic);
    const sendingMode = filmChoice ? 'video' : requestMode(sendingTool, body, manualTool);
    if (sendingMode === 'video' && !validVideoDraft(body, attachments)) { toast.error(T('Pentru video, adaugă poze și scrie cum vrei să se miște, sau trimite doar descrierea. Documentele nu sunt acceptate.', 'Для видео добавь фото и опиши движение или отправь только описание. Документы не поддерживаются.', 'For video, add photos and describe the motion, or send just a description. Documents are not supported.')); return; }
    setMessages((old) => [...old, { id: crypto.randomUUID(), role: 'user', text: body, attachments, liked: false }]);
    setText(''); setSpoken(''); setDrafts([]); setMenu(false); setNext([]); setStatus('submitted');
    const control = new AbortController();
    abort.current = control;
    let answer: string = crypto.randomUUID();
    const patch = (change: (line: AccountLine) => AccountLine) => {
      const key = answer;
      setMessages((old) => (old.some((m) => m.id === key) ? old.map((m) => (m.id === key ? change(m) : m)) : [...old, change({ id: key, role: 'assistant', text: '', attachments: [], liked: false })]));
    };
    const failed = (code: AiErrorCode) => patch((m) => ({ ...m, text: code === 'refused' ? T(...ACCOUNT_ERRORS[code]) : m.text ? `${m.text}\n\n${T(...ACCOUNT_ERRORS[code])}` : T(...ACCOUNT_ERRORS[code]) }));
    try {
      const response = await fetch('/api/ex-ai-account-chat', { method: 'POST', signal: control.signal, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chatId: current.current, text: body, attachments, lang: ui, mode: sendingMode, web, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
      if (response.status === 401) { onLeft(); failed('failed'); return; }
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
          if (event.t === 'thread') { current.current = event.id; setChatId(event.id); }
          else if (event.t === 'delta') { setStatus('streaming'); setStage(null); patch((m) => ({ ...m, text: m.text + event.text })); }
          else if (event.t === 'drawing') { setStatus('streaming'); setDrawing(true); }
          else if (event.t === 'searching') { setStatus('streaming'); setStage('search'); }
          else if (event.t === 'stage') { setStatus('streaming'); setStage(event.stage); }
          else if (event.t === 'image') { setDrawing(false); const made = parseAttachments([event.attachment]); patch((m) => ({ ...m, attachments: [...m.attachments, ...made] })); }
          else if (event.t === 'done') { patch((m) => ({ ...m, id: event.id, text: event.body })); answer = event.id; }
          else if (event.t === 'ideas') setNext(event.items.filter((item) => typeof item === 'string' && item.trim()).slice(0, 3));
          else if (event.t === 'error') failed(event.code);
        }
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) failed('failed');
    } finally {
      if (abort.current === control) { abort.current = null; setStatus('ready'); setDrawing(false); setStage(null); }
      refresh();
    }
  }, [text, drafts, uploading, ui, manualTool, automatic, web]); // eslint-disable-line react-hooks/exhaustive-deps

  const keepLocal = async (lines: AccountLine[], automatic = false) => {
    if (!localOwner || !lines.length) throw new Error('Local library not ready');
    const id = lines.length === 1 ? `answer-${lines[0]!.id}` : `${automatic ? 'auto' : 'chat'}-${chatId ?? lines[0]!.id}`;
    const old = (await offline({ op: 'get', owner: localOwner, id })).entry;
    const media: OfflineMedia[] = [];
    for (const line of lines) {
      for (const attachment of line.attachments) {
        if (attachment.mime === MUSIC_MIME) continue;
        const name = `${line.id.slice(0, 8)}-${attachment.name}`;
        const saved = old?.media.find((m) => m.name === name);
        if (saved) { media.push(saved); continue; }
        const { url } = await getLocalFile({ data: { path: attachment.path } });
        if (!url) throw new Error('File unavailable');
        const response = await fetch(url); if (!response.ok) throw new Error('File download failed');
        media.push(await mediaBytes(await response.blob(), name));
      }
      for (const doc of aiDocs(line.text)) {
        const name = `${line.id.slice(0, 8)}-${docFileName(doc.title, doc.kind)}`;
        const saved = old?.media.find((m) => m.name === name);
        if (saved) { media.push(saved); continue; }
        const { buildDoc } = await import('@/lib/ex-doc-build'); media.push(await mediaBytes(await buildDoc(doc), name));
      }
    }
    const body = lines.length === 1 ? lines[0]!.text : lines.map((line) => `## ${line.role === 'user' ? T('Eu', 'Я', 'Me') : 'EX AI'}\n\n${line.text}`).join('\n\n---\n\n');
    const category: OfflineCategory = lines.length > 1 ? 'conversations' : media.length ? (media.some((m) => m.mime === 'application/pdf') ? 'documents' : 'images') : 'answers';
    const title = chats.data?.chats.find((chat) => chat.id === chatId)?.title || lines[0]!.text.slice(0, 80) || 'EX AI';
    await saveOfflineAnswer(localOwner, id, title, body, media, category, automatic);
  };
  const saveLocal = (lines: AccountLine[]) => {
    setLocalSaving(true);
    localQueue.current = localQueue.current.catch(() => undefined).then(() => keepLocal(lines)).then(() => { toast.success(T('Salvat pe acest dispozitiv.', 'Сохранено на этом устройстве.', 'Saved on this device.')); }).catch(() => { toast.error(T('Nu s-a salvat complet. Verifică internetul și spațiul telefonului.', 'Копия не сохранена полностью. Проверь интернет и место на телефоне.', 'The complete copy was not saved. Check internet and device space.')); }).finally(() => setLocalSaving(false));
  };
  useEffect(() => {
    if (!autoLocal || !localOwner || busy || loading || !chatId || !messages.length) return;
    const lines = [...messages];
    localQueue.current = localQueue.current.catch(() => undefined).then(() => keepLocal(lines, true)).catch(() => { toast.error(T('Salvarea automată locală nu a reușit.', 'Локальное автосохранение не удалось.', 'Local autosave failed.')); });
  }, [autoLocal, localOwner, busy, loading, chatId, messages]); // eslint-disable-line react-hooks/exhaustive-deps
  const openLocal = () => { if (window.__exaiOfflineSend) void offline({ op: 'open', owner: localOwner }).catch(() => toast.error(T('Biblioteca locală nu este disponibilă.', 'Локальная библиотека недоступна.', 'Local library unavailable.'))); else setLocalView(true); };

  const voiceClosed = (turns: GuestTurn[]) => {
    setOverlay(null);
    if (!turns.length) return;
    const kept = turns.slice(-ACCOUNT_VOICE_TURNS).map((turn) => ({ role: turn.role, text: turn.text.slice(0, ACCOUNT_TEXT_MAX * 2) }));
    setMessages((old) => [...old, ...kept.map((turn) => ({ ...turn, id: crypto.randomUUID(), attachments: [], liked: false }))]);
    const into = current.current;
    const problem = () => toast.error(T('Convorbirea nu a putut fi salvată.', 'Разговор не удалось сохранить.', 'The call could not be saved.'));
    void saveVoice({ data: { chatId: into, turns: kept, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: ui } }).then((reply) => {
      if ('error' in reply) { problem(); return; }
      if (current.current === into) { current.current = reply.chatId; setChatId(reply.chatId); }
      if(reply.calendarMessages?.length)setMessages(old=>[...old,...reply.calendarMessages!.map(m=>({id:m.id,text:m.body,role:'assistant' as const,attachments:[],liked:false}))]);
      refresh();
    }).catch(problem);
  };

  const toggleLike = async (id: string, liked: boolean) => {
    const set = (value: boolean) => setMessages((list) => list.map((item) => (item.id === id ? { ...item, liked: value } : item)));
    set(liked);
    try { if (!(await like({ data: { id, liked } })).ok) throw new Error('failed'); }
    catch { set(!liked); toast.error(T('Aprecierea nu a putut fi salvată. Încearcă din nou.', 'Не удалось сохранить оценку. Попробуй ещё раз.', 'The like could not be saved. Try again.')); }
  };

  const threads = useMemo(() => (chats.data?.chats ?? []).map((chat) => ({ id: chat.id, title: chat.title, pinned: chat.pinned, archived: chat.archived, locked: false, updated_at: chat.updatedAt })), [chats.data]);
  const shown = useMemo(() => visibleAiThreads(threads, archived, find ?? ''), [threads, archived, find]);
  const pinned = shown.filter((t) => t.pinned), rest = shown.filter((t) => !t.pinned);

  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const list = Array.from(event.clipboardData.files);
    if (list.length) { event.preventDefault(); void addFiles(list); }
  };
  const choose = (input: HTMLInputElement | null) => { setMenu(false); input?.click(); };
  const picked = (input: HTMLInputElement) => { setMenu(false); const list = Array.from(input.files ?? []); input.value = ''; if (list.length) void addFiles(list); };

  const first = account.name?.split(' ')[0];
  const open = focused || text.length > 0 || drafts.length > 0 || busy;
  const empty = !messages.length && !loading && !busy;
  const answered = !busy && !loading && !text && !drafts.length && messages.at(-1)?.role === 'assistant';
  const followUps = answered && !hasVideo(messages.at(-1)?.text ?? '') && !hasFilm(messages.at(-1)?.text ?? '') ? (next.length ? next : ui === 'en' ? MORE_IDEAS_EN : AI_FALLBACK_IDEAS[ru ? 1 : 0] ?? []) : [];
  // The Android app leaves a short note about the phone (its name and installed games) on its own page; a browser has none.
  const [phone, setPhone] = useState(() => aiPhoneFacts(null));
  useEffect(() => {
    const read = () => setPhone(aiPhoneFacts((window as { __exaiPhone?: unknown }).__exaiPhone));
    read();
    window.addEventListener('exai-phone', read);
    return () => window.removeEventListener('exai-phone', read);
  }, []);
  const titles = chats.data?.chats;
  const ideaSets = useMemo(() => aiIdeaSets(aiAccountIdeaCards(ui, phone), aiInterests((titles ?? []).map((chat) => chat.title))), [ui, phone, titles]);
  const ideas = ideaSets.length ? ideaSets[ideaTurn % ideaSets.length]! : [];
  const special = mode !== 'general';
  const preservedDocs = useRef(new Set<string>());
  useEffect(() => {
    if (busy || loading) return;
    let cancelled = false;
    const pending = messages.filter((m) => m.role === 'assistant' && aiDocs(m.text).length && !preservedDocs.current.has(m.id));
    void (async () => {
      for (const m of pending) {
        if (cancelled) break;
        preservedDocs.current.add(m.id);
        try { await preserveDocuments(m.id, m.text); void client.invalidateQueries({ queryKey: ['exai-media'] }); }
        catch { preservedDocs.current.delete(m.id); if (!cancelled) toast.error(T('Documentul nu s-a salvat în bibliotecă. Redeschide conversația pentru a încerca din nou.', 'Документ не сохранён в медиатеку. Открой чат снова для повтора.', 'Document was not saved to the library. Reopen the chat to retry.')); }
      }
    })();
    return () => { cancelled = true; };
  }, [busy, loading, messages, client, T]);
  const rotate = empty && !special && !open && view === 'chat' && !overlay && ideaSets.length > 1;
  useEffect(() => {
    if (!rotate) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') setIdeaTurn((turn) => turn + 1); }, 2000);
    return () => window.clearInterval(timer);
  }, [rotate]);
  const row = (thread: (typeof threads)[number]) => <li key={thread.id} className="exai-thread" data-active={thread.id === chatId}>
    <button type="button" className="exai-thread-open" onClick={() => void pick(thread.id)}>{thread.title || T('Chat nou', 'Новый чат', 'New chat')}</button>
    <button type="button" className="exai-thread-more" aria-label={`${T('Acțiuni', 'Действия', 'Actions')}: ${thread.title}`} aria-expanded={rowMenu === thread.id} onClick={() => setRowMenu(thread.id)}><MoreHorizontal /></button>
  </li>;
  const openImage = T('Deschide imaginea', 'Открыть изображение', 'Open the picture');
  const launchers = view === 'chat' && !side && !viewer && !rowMenu && !overlay && !help && !feedback;
  const closeSide = () => { setSide(false); setFind(null); setRowMenu(null); setConfirmDelete(false); setSettings(false); };
  // The phone's Back button closes what is open, newest first, before it leaves the page.
  useBackClose(view !== 'chat', () => setView('chat'));
  useBackClose(side, closeSide);
  useBackClose(menu, () => setMenu(false));
  useBackClose(!!rowMenu, () => setRowMenu(null));
  useBackClose(!!viewer, () => setViewer(null));
  useBackClose(overlay !== null, () => setOverlay(null));
  const back = T('Înapoi', 'Назад', 'Back');
  const phoneNote = `\n\n—\nEX AI · ${account.email}\n${typeof navigator === 'undefined' ? '' : navigator.userAgent}`;

  if (overlay === 'translate') return <Suspense fallback={<div className="exai" aria-busy="true" />}><GuestTranslate linkKey={null} account={{ prepare: () => prepareVoice(), createRoom: (pair) => createRoom({ data: pair }), onClose: () => setOverlay(null) }} /></Suspense>;

  return <div className="exai" lang={ui}>
    <header className="exai-top">
      <button type="button" className="exai-round" aria-label={T('Conversații și cont', 'Чаты и аккаунт', 'Conversations and account')} onClick={() => { setMenu(false); setSide(true); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M4 15h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
      {view === 'images' && <h1 className="exai-title">{T('Biblioteca media', 'Медиатека', 'Media library')}</h1>}{view === 'downloads' && <h1 className="exai-title">{T('Descărcări', 'Загрузки', 'Downloads')}</h1>}
      <div className="exai-top-actions">{messages.length > 0 && !busy && <button type="button" className="exai-round" disabled={localSaving || !localOwner} aria-label={T('Salvează conversația offline', 'Сохранить чат офлайн', 'Save conversation offline')} onClick={() => saveLocal(messages)}><Download /></button>}{view !== 'chat' && <button type="button" className="exai-round" aria-label={T('Înapoi la chat', 'Назад в чат', 'Back to the chat')} onClick={() => setView('chat')}><X /></button>}</div>
    </header>

    {view === 'downloads' ? <DownloadsCenter T={T} owner={localOwner} lang={ui} /> : view === 'images' ? <MediaLibrary T={T} owner={localOwner} onChat={(id) => void pick(id)} /> : empty ? <div className="exai-empty">
      <img src={face.url} alt="EX AI" width={720} height={252} className="exai-face" />
      {special ? <><h1>{STUDIO[mode].name}</h1><p>{studioPick(STUDIO[mode].hint, ui)}</p></> : <><h1>{first ? T(`Salut, ${first}! 👋`, `Привет, ${first}! 👋`, `Hi, ${first}! 👋`) : T('Salut! 👋', 'Привет! 👋', 'Hi! 👋')}</h1>
      <p>{T('Cu ce te pot ajuta?', 'Чем могу помочь?', 'How can I help?')}</p></>}
      {!open && special && <ul className="exai-ideas" key={mode}>{STUDIO[mode].ideas.map((idea, index) => { const prompt = studioPick(idea.prompt, ui); return <li key={idea.icon} style={{ animationDelay: `${index * 90}ms` }}><button type="button" data-platform="chat" onClick={() => { if (prompt) setText(prompt); else setMenu(true); field.current?.focus(); }}><IdeaMark brand={null} icon={idea.icon} /><span><strong>{studioPick(idea.title, ui)}</strong></span></button></li>; })}</ul>}
      {!open && !special && <ul className="exai-ideas" key={ideaTurn % Math.max(1, ideaSets.length)} aria-live="polite">{ideas.map(({ icon, title, hint, prompt, topic }, index) => <li key={title} style={{ animationDelay: `${index * 90}ms` }}><button type="button" data-platform={aiIdeaBrand({ topic, prompt }) ?? 'chat'} onClick={() => { if (prompt) setText(prompt); else setMenu(true); field.current?.focus(); }}><IdeaMark brand={aiIdeaBrand({ topic, prompt })} icon={icon} /><span><strong>{title}</strong><small>{hint}</small></span></button></li>)}</ul>}
    </div> : <Conversation className="exai-log">
      <ConversationContent className="exai-log-content">
        {loading && <p className="exai-note">{T('Se încarcă…', 'Загрузка…', 'Loading…')}</p>}
        {messages.map((message) => <Message key={message.id} from={message.role}>
          {message.attachments.some((f) => f.kind === 'image') && <div className="exai-images">{message.attachments.filter((f) => f.kind === 'image').map((file) => <AccountImage key={file.path} file={file} onOpen={setViewer} label={openImage} T={T} />)}</div>}
          {message.attachments.filter((f) => f.kind === 'file' && f.mime !== MUSIC_MIME).map((file) => <span key={file.path} className="exai-file"><FileText />{file.name}</span>)}
          {message.text && <MessageContent>{message.role === 'assistant' ? <MessageResponse components={AI_MARKDOWN}>{videoShownBody(musicShownBody(mapShownBody(midiShownBody(docShownBody(liveShownBody(calendarShown(message.text)))))))}</MessageResponse> : <span className="whitespace-pre-wrap break-words">{message.text}</span>}</MessageContent>}
          {message.role === 'assistant' && needsFilmDuration(message.text) && <div className="exai-film-duration" role="group" aria-label={T('Durata filmului', 'Длина фильма', 'Film duration')}>
            {FILM_MINUTES.map((minutes) => <button key={minutes} type="button" disabled={busy || uploading || drafts.length > 0 || message !== messages.at(-1)} onClick={() => void send(T(`${minutes} ${minutes === 1 ? 'minut' : 'minute'}`, `${minutes} ${minutes === 1 ? 'минута' : minutes < 5 ? 'минуты' : 'минут'}`, `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`), true)}>{minutes} min</button>)}
            <small>{T('Durata mai mare consumă mai multe credite AI.', 'Более длинный фильм расходует больше AI-кредитов.', 'Longer films use more AI credits.')}</small>
          </div>}
          {message.role === 'assistant' && !(busy && message === messages.at(-1)) && <><CalendarCards body={message.text} T={T} email={account.email} /><AiGeneratedVideo id={message.id} body={message.text} T={T} /><AiGeneratedFilm id={message.id} body={message.text} T={T} /><AnswerCards body={videoShownBody(message.text)} T={T} ui={ui} /><AiSongs id={message.id} body={videoShownBody(message.text)} attachments={message.attachments} T={T} onMade={(file) => setMessages((list) => list.map((item) => (item.id === message.id ? { ...item, attachments: [...item.attachments, file] } : item)))} /><AiShortcuts body={videoShownBody(message.text)} ru={ru} apps={false} />{message.text.trim() && !hasVideo(message.text) && <div className="exai-actions"><AiCopyButton body={message.text} ru={ru} /><button type="button" className="exai-copy" disabled={localSaving || !localOwner} onClick={() => saveLocal([message])}><Download aria-hidden="true" />{T('Salvează offline', 'Сохранить офлайн', 'Save offline')}</button><button type="button" className="exai-copy exai-like" data-liked={message.liked} aria-pressed={message.liked} aria-label={message.liked ? T('Retrage aprecierea', 'Убрать «нравится»', 'Remove the like') : T('Apreciază răspunsul', 'Нравится ответ', 'Like the answer')} onClick={() => void toggleLike(message.id, !message.liked)}><Heart aria-hidden="true" fill={message.liked ? 'currentColor' : 'none'} /><span>{message.liked ? T('Apreciat', 'Нравится', 'Liked') : T('Apreciază', 'Нравится', 'Like')}</span></button></div>}{message.liked && ui !== 'en' && <p className="exai-thanks" role="status">{aiThanks(message.id, ru)}</p>}</>}
          {message.role === 'user' && message.text.trim() && <AiCopyButton own body={message.text} ru={ru} />}
        </Message>)}
        {status === 'submitted' && <Message from="assistant"><Shimmer className="exai-thinking">{mode === 'video' ? filmLength(messages.at(-1)?.text ?? '') ? T('Scriu scenariul filmului…', 'Пишу сценарий фильма…', 'Writing the film screenplay…') : videoLength(messages.at(-1)?.text ?? '') ? T('Pornesc videoclipul…', 'Запускаю видео…', 'Starting the video…') : T('Pregătesc alegerea duratei…', 'Готовлю выбор длительности…', 'Preparing duration choices…') : T('Mă gândesc…', 'Думаю…', 'Thinking…')}</Shimmer></Message>}
        {stage && !drawing && <Message from="assistant"><Shimmer className="exai-thinking">{stage === 'search' ? T('Se caută pe internet…', 'Ищу в интернете…', 'Searching the internet…') : stage === 'read' ? T('Se analizează sursele…', 'Анализирую источники…', 'Reading the sources…') : stage === 'watch' ? T('Privesc videoclipul…', 'Смотрю видео…', 'Watching the video…') : T('Se pregătește răspunsul…', 'Готовлю ответ…', 'Preparing the answer…')}</Shimmer></Message>}
        {busy && !drawing && docWriting(messages.at(-1)?.text ?? '') && <Message from="assistant"><Shimmer className="exai-thinking">{T('Scriu documentul…', 'Пишу документ…', 'Writing the document…')}</Shimmer></Message>}
        {busy && !drawing && midiWriting(messages.at(-1)?.text ?? '') && <Message from="assistant"><Shimmer className="exai-thinking">{T('Scriu notele…', 'Пишу ноты…', 'Writing the notes…')}</Shimmer></Message>}
        {drawing && <Message from="assistant"><span className="exai-image-wait exai-drawing" /><Shimmer className="exai-thinking">{T('Creez imaginea…', 'Создаю изображение…', 'Making the picture…')}</Shimmer></Message>}
      </ConversationContent>
      <ConversationScrollButton className="exai-down" aria-label={T('Jos', 'Вниз', 'Down')} />
    </Conversation>}

    {view === 'chat' && <div className="exai-composer" data-open={open} data-typing={focused}>
      {toolBar}
      {mode === 'gaming' && <a className="exai-studio-sensi" href={STUDIO_SENSI_PATH} target="_blank" rel="noopener">{T('Generează setări Free Fire', 'Создать настройки Free Fire', 'Generate Free Fire settings')}</a>}
      {followUps.length > 0 && <div className="exai-next" role="group" aria-label={T('Idei pentru continuare', 'Идеи для продолжения', 'Ideas to continue')}>{followUps.map((idea) => <button key={idea} type="button" onClick={() => void send(idea)}>{idea}</button>)}</div>}
      {menu && <>
        <button type="button" className="exai-menu-shade" aria-label={T('Închide meniul', 'Закрыть меню', 'Close the menu')} onClick={() => setMenu(false)} />
        <div className="exai-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => choose(camera.current)}><span><Camera /></span>{T('Cameră', 'Камера', 'Camera')}</button>
          <button type="button" role="menuitem" onClick={() => choose(photo.current)}><span><ImageIcon /></span>{T('Poze', 'Фото', 'Photos')}</button>
          <button type="button" role="menuitem" onClick={() => choose(files.current)}><span><Paperclip /></span>{T('Fișiere', 'Файлы', 'Files')}</button>
          <button type="button" role="menuitem" onClick={() => choose(clips.current)}><span><VideoIcon /></span>{T('Video', 'Видео', 'Video')}</button>
        </div>
      </>}
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={(e) => picked(e.currentTarget)} />
      <input ref={photo} hidden type="file" accept="image/*" multiple onChange={(e) => picked(e.currentTarget)} />
      <input ref={files} hidden type="file" accept=".pdf,.txt,.md,.csv,.json,.log,image/*" multiple onChange={(e) => picked(e.currentTarget)} />
      <input ref={clips} hidden type="file" accept="video/*" onChange={(e) => picked(e.currentTarget)} />
      <PromptInput className="exai-form" onSubmit={() => { void send(); }} onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
        {drafts.length > 0 && <PromptInputHeader className="exai-drafts">{drafts.map((draft) => <span key={draft.id} className="exai-draft" data-wait={!draft.attachment}>
          {draft.preview ? <img src={draft.preview} alt="" /> : <FileText />}
          {!draft.preview && <em>{draft.name}</em>}
          <button type="button" aria-label={T('Scoate fișierul', 'Убрать файл', 'Remove the file')} onClick={() => setDrafts((old) => old.filter((d) => d.id !== draft.id))}><X /></button>
        </span>)}</PromptInputHeader>}
        <PromptInputTextarea ref={field} className="exai-field" rows={1} value={text} maxLength={ACCOUNT_TEXT_MAX} placeholder={mode === 'video' ? T('Descrie videoclipul; pentru film scrie și durata, ex. 2 minute', 'Опиши видео; для фильма укажи длину, напр. 2 минуты', 'Describe the video; for a film add the length, e.g. 2 minutes') : T('Întreabă orice', 'Спросите что угодно', 'Ask anything')} aria-label={T('Mesaj pentru EX AI', 'Сообщение для EX AI', 'Message for EX AI')} onChange={(e) => { setText(e.currentTarget.value); setSpoken(''); }} onPaste={paste} />
        <PromptInputFooter className="exai-foot">
          <PromptInputButton className="exai-plus" aria-label={T('Adaugă poze sau fișiere', 'Добавить фото или файл', 'Add photos or files')} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Plus /></PromptInputButton>
          <PromptInputButton className="exai-globe" aria-pressed={web} aria-label={T('Caută pe internet', 'Искать в интернете', 'Search the internet')} title={T('Caută pe internet', 'Искать в интернете', 'Search the internet')} onMouseDown={(event) => event.preventDefault()} onClick={() => setWeb((v) => !v)}><Globe />{web && <span>{T('Internet', 'Интернет', 'Internet')}</span>}</PromptInputButton>
          {busy ? <PromptInputSubmit className="exai-send" status={status} onStop={() => abort.current?.abort()} aria-label={T('Oprește', 'Остановить', 'Stop')} />
            : (text.trim() || drafts.length > 0) && <PromptInputSubmit className="exai-send" disabled={!canSend} aria-label={T('Trimite', 'Отправить', 'Send')}><ArrowUp /></PromptInputSubmit>}
        </PromptInputFooter>
      </PromptInput>
    </div>}

    {launchers && <>
      <Launcher storeKey="exai-acc-voice-position" top={72} label={T('Vorbește cu EX AI', 'Говорить с EX AI', 'Talk with EX AI')} hint={T('Trage butonul unde vrei pe ecran', 'Перетащи кнопку в удобное место', 'Drag the button anywhere on the screen')} onOpen={() => setOverlay('voice')}><svg className="exai-voice-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M7 13v6M13 5v22M19 9v14M25 13v6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" /></svg></Launcher>
      <Launcher storeKey="exai-acc-translate-position" top={130} label={T('Traducător', 'Переводчик', 'Translator')} hint={T('Trage butonul unde vrei pe ecran', 'Перетащи кнопку в удобное место', 'Drag the button anywhere on the screen')} onOpen={() => setOverlay('translate')}><svg className="exai-voice-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4 9h13M10.5 7v14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /><path d="M16 27l5-11 5 11M17.6 23.5h6.8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></Launcher>
      <Launcher bare storeKey="exai-acc-studio-position" top={188} label={T('Asistenți EX AI', 'Помощники EX AI', 'EX AI assistants')} hint={T('Trage butonul unde vrei pe ecran', 'Перетащи кнопку в удобное место', 'Drag the button anywhere on the screen')} onOpen={() => { setMenu(false); setOverlay('studio'); }}><img src={launcherArt.url} alt="" width={46} height={46} draggable={false} /></Launcher>
    </>}

    {side && <aside className="exai-side" aria-label={T('Conversațiile EX AI', 'Чаты EX AI', 'EX AI conversations')}>
      <button type="button" className="exai-round exai-side-close" aria-label={T('Închide', 'Закрыть', 'Close')} onClick={closeSide}><X /></button>
      <div className="exai-side-scroll">
        <nav className="exai-side-nav">
          <button type="button" onClick={openLocal}><Download />{T('Salvate offline', 'Сохранено офлайн', 'Saved offline')}</button>
          <button type="button" onClick={fresh}><Home />{T('Acasă', 'Главная', 'Home')}</button>
          <button type="button" onClick={() => { setSide(false); setView('images'); }}><Images />{T('Imagini', 'Изображения', 'Pictures')}</button>
          <button type="button" onClick={() => { setSide(false); setView('downloads'); }}><HardDriveDownload />{T('Descărcări', 'Загрузки', 'Downloads')}</button>
          <button type="button" aria-pressed={archived} onClick={() => setArchived((value) => !value)}><Archive />{archived ? T('Toate conversațiile', 'Все чаты', 'All conversations') : T('Arhivate', 'Архив', 'Archived')}</button>
        </nav>
        {find !== null && <input className="exai-find" autoFocus value={find} placeholder={T('Caută în conversații', 'Поиск по чатам', 'Search conversations')} aria-label={T('Caută în conversații', 'Поиск по чатам', 'Search conversations')} onChange={(e) => setFind(e.currentTarget.value)} />}
        {pinned.length > 0 && <><h2>{T('Fixate', 'Закреплено', 'Pinned')}</h2><ul>{pinned.map(row)}</ul></>}
        <h2>{T('Conversații', 'Чаты', 'Conversations')}</h2>
        {rest.length > 0 ? <ul>{rest.map(row)}</ul> : <p className="exai-note">{chats.isLoading ? T('Se încarcă…', 'Загрузка…', 'Loading…') : chats.isError ? T('Conversațiile nu s-au încărcat.', 'Чаты не загрузились.', 'The conversations did not load.') : find ? T('Nimic găsit.', 'Ничего не найдено.', 'Nothing found.') : pinned.length ? '' : T('Aici apar conversațiile tale cu EX AI.', 'Здесь появятся твои чаты с EX AI.', 'Your conversations with EX AI appear here.')}</p>}
      </div>
      <div className="exai-side-bar">
        <button type="button" className="exai-new" onClick={fresh}><SquarePen />{T('Chat nou', 'Новый чат', 'New chat')}</button>
        <span className="exai-side-tools"><button type="button" className="exai-round" aria-label={T('Setări', 'Настройки', 'Settings')} onClick={() => setSettings(true)}><Settings /></button>
        <button type="button" className="exai-round" aria-label={T('Caută în conversații', 'Поиск по чатам', 'Search conversations')} aria-pressed={find !== null} onClick={() => setFind(find === null ? '' : null)}><Search /></button></span>
      </div>
    </aside>}
    {rowMenu && <AccountThreadMenu key={rowMenu} chat={chats.data?.chats.find((chat) => chat.id === rowMenu) ?? null} T={T} locale={ui} onClose={() => setRowMenu(null)} onOpen={(id) => void pick(id)} onChanged={refresh} onDeleted={(id) => { if (id === chatId) fresh(); }} />}
    {viewer && <AccountViewer path={viewer} T={T} onClose={() => setViewer(null)} />}
    {settings && <GlassOverlay label={T('Setări', 'Настройки', 'Settings')} closeLabel={back} onClose={() => { setSettings(false); setConfirmDelete(false); }}><div className="exglass-body exai-settings">
        <h2 className="exai-acc-head">{T('Cont', 'Аккаунт', 'Account')}</h2>
        <p className="exai-acc-mail">{account.name ? `${account.name} · ` : ''}{account.email}</p>
        <nav className="exai-side-nav exai-acc-nav">
          <button type="button" onClick={() => void leave(false)}><LogOut />{T('Ieși din cont', 'Выйти', 'Sign out')}</button>
          {confirmDelete
            ? <button type="button" data-danger="true" onClick={() => void leave(true)}><UserX />{T('Da, șterge contul și conversațiile', 'Да, удалить аккаунт и чаты', 'Yes, delete the account and chats')}</button>
            : <button type="button" data-danger="true" onClick={() => setConfirmDelete(true)}><UserX />{T('Șterge contul EX AI', 'Удалить аккаунт EX AI', 'Delete the EX AI account')}</button>}
        </nav>
        <h2 className="exai-acc-head">{T('Salvare locală', 'Локальное сохранение', 'Local saving')}</h2>
        <nav className="exai-side-nav"><button type="button" role="switch" aria-checked={autoLocal} disabled={!localOwner} onClick={() => { const value = !autoLocal; void offline({ op: 'prefs', owner: localOwner, auto: value }).then(() => setAutoLocal(value)).catch(() => toast.error(T('Setarea nu s-a salvat.', 'Настройка не сохранена.', 'Setting not saved.'))); }}>{T('Salvare automată offline', 'Автосохранение офлайн', 'Automatic offline saving')} · {autoLocal ? 'ON' : 'OFF'}</button>
        <button type="button" onClick={openLocal}><Download />{T('Salvate offline', 'Сохранено офлайн', 'Saved offline')}</button>
        <button type="button" data-danger="true" onClick={() => { if (!window.confirm(T('Ștergi toate datele locale ale contului? Conversațiile online rămân.', 'Удалить все локальные данные аккаунта? Онлайн-чаты останутся.', 'Delete all local account data? Online chats stay.'))) return; setAutoLocal(false); void downloads.clear().catch(() => undefined); void offline({ op: 'prefs', owner: localOwner, auto: false }).then(() => localQueue.current).then(() => offline({ op: 'clear', owner: localOwner })).then(() => toast.success(T('Datele locale au fost șterse.', 'Локальные данные удалены.', 'Local data deleted.'))).catch(() => toast.error(T('Ștergerea nu a reușit.', 'Удаление не удалось.', 'Deletion failed.'))); }}>{T('Șterge toate datele locale', 'Удалить все локальные данные', 'Delete all local data')}</button></nav>
        <h2 className="exai-acc-head">{T('Limbă', 'Язык', 'Language')}</h2>
        <div className="exai-langs" role="group" aria-label={T('Limbă', 'Язык', 'Language')}>{LANG_CHOICES.map((code) => <button key={code} type="button" className="exglass-pill" aria-pressed={lang === code} onClick={() => onLang(code)}>{T(...LANG_NAMES[code])}</button>)}</div>
        <h2 className="exai-acc-head">{T('Ajutor și suport', 'Помощь и поддержка', 'Help and support')}</h2>
        <nav className="exai-side-nav exai-acc-nav">
          <a href={supportMail('EX AI Support', phoneNote)}><Mail />{T('Contactează-ne', 'Связаться с нами', 'Contact us')}</a>
          <button type="button" onClick={() => setFeedback('problem')}><Bug />{T('Raportează o problemă', 'Сообщить о проблеме', 'Report a problem')}</button>
          <button type="button" onClick={() => setFeedback('like')}><MessageSquareText />{T('Trimite feedback', 'Отправить отзыв', 'Send feedback')}</button>
          <button type="button" onClick={() => setHelp('faq')}><CircleHelp />{T('Întrebări frecvente', 'Частые вопросы', 'Frequently asked questions')}</button>
          <button type="button" onClick={() => setHelp('privacy')}><ShieldCheck />{T('Politica de confidențialitate', 'Политика конфиденциальности', 'Privacy Policy')}</button>
          <button type="button" onClick={() => setHelp('terms')}><ScrollText />{T('Termeni și condiții', 'Условия использования', 'Terms of Service')}</button>
        </nav>
    </div></GlassOverlay>}
    {localView && <OfflinePanel T={T} onClose={() => setLocalView(false)} />}
    {help && <GlassOverlay label={help === 'faq' ? T('Întrebări frecvente', 'Частые вопросы', 'Frequently asked questions') : T(...LEGAL_TITLE[help])} closeLabel={back} onClose={() => setHelp(null)}><div className="exglass-body">{help === 'faq' ? <FaqText ui={ui} /> : <LegalText kind={help} ui={ui} />}</div></GlassOverlay>}
    {feedback && <AccountFeedback start={feedback} ui={ui} T={T} onClose={() => setFeedback(null)} />}
    <CalendarDue T={T} email={account.email} />
    {overlay === 'studio' && <StudioMenu active={tool} lang={ui} T={T} onPick={chooseMode} onClose={closeStudio} />}
    {overlay === 'voice' && <Suspense fallback={null}><GuestVoice prepare={() => prepareVoice()} ui={ui} T={T} onTranscript={setSpoken} indicator={toolBar} onClose={voiceClosed} /></Suspense>}
  </div>;
}
