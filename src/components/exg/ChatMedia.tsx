import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Download, Pause, Play, Reply, X } from "lucide-react";
import { ChatComposer } from "./ChatComposer";
import type { VoiceClip } from "./VoiceMessage";
import { isChatVoice } from "@/lib/voice";
import { useI18n } from "@/lib/i18n";
import { useSignedUrl } from "@/lib/storage";
import { chatStamp, isChatVideo, mediaClock } from "@/lib/chat-media";
import { isChatPhotoSwipe, isSwipeReply, swipeReplyOffset } from "@/lib/chat-photo-gesture";

/** Centered time between message groups. */
export function ChatStamp({ iso }: { iso: string }) {
  const ru = useI18n().lang === "ru";
  return <p className="chat-stamp">{chatStamp(iso, ru)}</p>;
}

/** Long press (or right click) for the message menu; the click that ends a long press is swallowed. */
export function useLongPress(onLongPress: (id: string) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const clear = () => { if (timer.current !== undefined) clearTimeout(timer.current); timer.current = undefined; start.current = null; };
  useEffect(() => clear, []);
  return (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      clear();
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => { fired.current = true; timer.current = undefined; try { navigator.vibrate?.(12); } catch { /* unsupported */ } onLongPress(id); }, 450);
    },
    onPointerMove: (e: React.PointerEvent) => { const s = start.current; if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) clear(); },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); clear(); fired.current = true; onLongPress(id); },
    onClickCapture: (e: React.MouseEvent) => { if (fired.current) { fired.current = false; e.preventDefault(); e.stopPropagation(); } },
  });
}

function ProgressRing({ pct }: { pct: number }) {
  return (
    <span className="chat-media-ring" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" /><circle cx="22" cy="22" r="20" className="arc" strokeDasharray="125.66" strokeDashoffset={125.66 * (1 - Math.max(4, pct) / 100)} /></svg>
    </span>
  );
}

/** Photo or video thumbnail shown without a bubble. `pct` marks a file that is still uploading. */
export function MediaTile({ url, video, onOpen, pct, label }: { url: string | null; video: boolean; onOpen?: (() => void) | undefined; pct?: number | undefined; label: string }) {
  const [ready, setReady] = useState(false);
  return (
    <button type="button" className={`chat-media-tile ${ready ? "" : "is-loading"}`} aria-label={label} disabled={!onOpen} onClick={(e) => { e.stopPropagation(); onOpen?.(); }}>
      {url && (video
        ? <video src={`${url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} onLoadedData={() => setReady(true)} onLoadedMetadata={() => setReady(true)} />
        : <img src={url} alt="" draggable={false} onLoad={() => setReady(true)} />)}
      {video && <Play className="chat-media-play" fill="currentColor" aria-hidden="true" />}
      {pct !== undefined && <ProgressRing pct={pct} />}
    </button>
  );
}

/** Signed thumbnail for a stored chat photo or video. */
export function ChatMedia({ path, onOpen }: { path: string; onOpen: () => void }) {
  const ru = useI18n().lang === "ru";
  const url = useSignedUrl("chat-images", path);
  const video = isChatVideo(path);
  return <MediaTile url={url} video={video} onOpen={url ? onOpen : undefined} label={video ? (ru ? "Открыть видео" : "Deschide videoclipul") : (ru ? "Открыть фото" : "Deschide fotografia")} />;
}

/**
 * Full viewer: one tap on the media fills the whole screen, another tap brings the framed view back.
 * The media element stays mounted across both states so playback never restarts.
 */
export function MediaViewer({ url, video, name, avatar, when, onClose, onReply, onReplyVoice }: {
  url: string | null; video: boolean; name: string; avatar?: ReactNode; when: string; onClose: () => void;
  onReply?: ((text: string) => Promise<boolean>) | undefined;
  onReplyVoice?: ((clip: VoiceClip) => Promise<boolean>) | undefined;
}) {
  const ru = useI18n().lang === "ru";
  const ref = useRef<HTMLVideoElement>(null);
  const [full, setFull] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [dragX, setDragX] = useState(0);
  const gesture = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const toggle = () => { const v = ref.current; if (!v) return; if (v.paused) void v.play().catch(() => {}); else v.pause(); };
  const photoPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (video || (e.pointerType === "mouse" && e.button !== 0)) return;
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, horizontal: false };
    suppressClick.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is optional on older browsers */ }
  };
  const photoPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.horizontal && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      gesture.current = null;
      setDragX(0);
      return;
    }
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) g.horizontal = true;
    setDragX(g.horizontal ? dx : 0);
  };
  const photoPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    suppressClick.current = g.horizontal && Math.abs(dx) > 8;
    if (g.horizontal && isChatPhotoSwipe(dx, dy)) setFull((f) => !f);
    gesture.current = null;
    setDragX(0);
  };
  const photoClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClick.current) { suppressClick.current = false; e.preventDefault(); return; }
    setFull((f) => !f);
  };
  return createPortal(
    <div className={`chat-viewer ${full ? "is-full" : ""} ${!video ? "has-photo" : ""}`} role="dialog" aria-modal="true" aria-label={video ? "Video" : "Foto"}>
      {url && !video && <img className="chat-viewer-backdrop" src={url} alt="" aria-hidden="true" draggable={false} />}
      <header className="chat-viewer-top">
        <button type="button" aria-label={ru ? "Закрыть" : "Închide"} onClick={onClose}><X size={30} /></button>
        <span className="chat-viewer-avatar">{avatar}</span>
        <span className="min-w-0 flex-1"><b className="block truncate text-lg leading-tight">{name}</b><span className="block text-sm text-muted-foreground">{when}</span></span>
        {url && <a href={`${url}${url.includes("?") ? "&" : "?"}download=`} aria-label={ru ? "Скачать" : "Descarcă"} className="grid h-11 w-11 place-items-center"><Download size={26} /></a>}
      </header>
      <div className={`chat-viewer-stage ${dragX ? "is-dragging" : ""}`}
        style={{ "--viewer-drag-x": `${video ? 0 : dragX}px` } as CSSProperties}
        onPointerDown={photoPointerDown} onPointerMove={photoPointerMove} onPointerUp={photoPointerUp}
        onPointerCancel={() => { gesture.current = null; suppressClick.current = true; setDragX(0); }}
        onClick={photoClick} data-testid="chat-viewer-stage">
        {!url ? <span className="m-auto animate-pulse text-muted-foreground">…</span> : video ? (
          <video ref={ref} src={url} autoPlay playsInline loop
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)} onDurationChange={(e) => setDur(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)} />
        ) : <img src={url} alt="" draggable={false} />}
        {video && url && (
          <div className="chat-viewer-controls" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label={playing ? (ru ? "Пауза" : "Pauză") : (ru ? "Воспроизвести" : "Redă")} onClick={toggle}>
              {playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
            </button>
            <input type="range" className="chat-seek" min={0} max={dur || 0} step={0.1} value={Math.min(cur, dur || 0)} aria-label={ru ? "Перемотка" : "Poziție în videoclip"}
              style={{ ["--seek" as string]: `${dur ? (cur / dur) * 100 : 0}%` }}
              onChange={(e) => { const t = Number(e.target.value); setCur(t); if (ref.current) ref.current.currentTime = t; }} />
            <span className="tabular-nums">{mediaClock(dur - cur)}</span>
          </div>
        )}
      </div>
      {onReply && (
        <div className="chat-viewer-reply">
          <ChatComposer value={reply} onChange={setReply} disabled={sending}
            onSend={() => {
              const text = reply.trim();
              if (!text || sending) return;
              setSending(true);
              void onReply(text).then((ok) => { if (ok) { setReply(""); onClose(); } }).finally(() => setSending(false));
            }}
            onVoice={onReplyVoice ? async (clip) => { if (await onReplyVoice(clip)) onClose(); } : undefined} />
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Viewer for a stored chat photo or video. */
export function ChatMediaViewer({ path, ...rest }: { path: string; name: string; avatar?: ReactNode; when: string; onClose: () => void; onReply?: ((text: string) => Promise<boolean>) | undefined; onReplyVoice?: ((clip: VoiceClip) => Promise<boolean>) | undefined }) {
  const url = useSignedUrl("chat-images", path);
  return <MediaViewer url={url} video={isChatVideo(path)} {...rest} />;
}

function QuoteThumb({ path }: { path: string }) {
  const url = useSignedUrl("chat-images", path);
  if (!url) return <span className="chat-reply-wait" />;
  return isChatVideo(path) ? <video src={`${url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} /> : <img src={url} alt="" draggable={false} />;
}

/** The message being answered, shown above the reply: a faded picture for photos and videos, a short line otherwise. */
export function ChatReplyQuote({ label, path, text, onOpen }: { label: string; path?: string | null | undefined; text: string; onOpen?: (() => void) | undefined }) {
  const ru = useI18n().lang === "ru";
  const media = !!path && !isChatVoice(path);
  return (
    <div className="chat-reply">
      <span className="chat-reply-label">{label}</span>
      {media
        ? <button type="button" className="chat-reply-thumb" aria-label={ru ? "Открыть фото" : "Deschide fotografia"} onClick={(e) => { e.stopPropagation(); onOpen?.(); }}><QuoteThumb path={path} /></button>
        : <p className="chat-reply-text">{text || (path ? (ru ? "🎤 Голосовое сообщение" : "🎤 Mesaj vocal") : "…")}</p>}
    </div>
  );
}

/** Bar above the composer while answering or editing a message. */
export function ChatReplyBar({ title, text, path, onCancel }: { title: string; text: string; path?: string | null | undefined; onCancel: () => void }) {
  const ru = useI18n().lang === "ru";
  const media = !!path && !isChatVoice(path);
  return (
    <div className="chat-reply-bar">
      <span className="min-w-0 flex-1">
        <b className="block truncate">{title}</b>
        <span className="block truncate">{text || (media ? (ru ? "Фото" : "Fotografie") : path ? (ru ? "Голосовое сообщение" : "Mesaj vocal") : "")}</span>
      </span>
      {media && <span className="chat-reply-bar-thumb"><QuoteThumb path={path} /></span>}
      <button type="button" aria-label={ru ? "Отмена" : "Anulează"} onClick={onCancel}><X size={20} /></button>
    </div>
  );
}

/** Message row that follows a sideways drag (theirs to the right, mine to the left) and starts a reply on release. */
export function SwipeReplyRow({ mine, className = "", onReply, children }: { mine: boolean; className?: string; onReply?: (() => void) | undefined; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const g = useRef<{ id: number; x: number; y: number; horizontal: boolean; armed: boolean } | null>(null);
  const swallow = useRef(false);
  const place = (px: number, live: boolean) => {
    const el = row.current;
    if (!el) return;
    el.style.transition = live ? "none" : "";
    el.style.transform = px ? `translateX(${px}px)` : "";
    el.style.setProperty("--swipe", String(Math.min(1, Math.abs(px) / 56)));
  };
  if (!onReply) return <div className={`chat-row ${mine ? "mine" : ""} ${className}`}>{children}</div>;
  return (
    <div ref={row} className={`chat-row is-swipe ${mine ? "mine" : ""} ${className}`}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, horizontal: false, armed: false };
        swallow.current = false;
      }}
      onPointerMove={(e) => {
        const s = g.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        if (!s.horizontal) {
          if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g.current = null; return; }
          if (Math.abs(dx) < 12 || swipeReplyOffset(dx, mine) === 0) return;
          s.horizontal = true;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* optional */ }
        }
        const armed = isSwipeReply(dx, dy, mine);
        if (armed && !s.armed) { try { navigator.vibrate?.(10); } catch { /* unsupported */ } }
        s.armed = armed;
        place(swipeReplyOffset(dx, mine), true);
      }}
      onPointerUp={(e) => {
        const s = g.current;
        if (!s || s.id !== e.pointerId) return;
        g.current = null;
        if (!s.horizontal) return;
        swallow.current = true;
        place(0, false);
        if (isSwipeReply(e.clientX - s.x, e.clientY - s.y, mine)) onReply();
      }}
      onPointerCancel={() => { if (g.current?.horizontal) place(0, false); g.current = null; }}
      onClickCapture={(e) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <span className="chat-swipe-hint" aria-hidden="true"><Reply size={18} /></span>
      {children}
    </div>
  );
}
