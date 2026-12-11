import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AudioLines, ChevronDown, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useLiveVoice, type LiveEvent } from '@/hooks/use-live-voice';
import { prepareAiVoice, saveAiVoiceTurns } from '@/lib/ex-ai.functions';
import { voiceTurns, voiceTurnsToSave, VOICE_TURNS_MAX, type VoiceFragment, type VoiceImageShape, type VoicePicture, type VoiceSavedMessage, type VoiceTurn } from '@/lib/ex-ai-voice';
import { AI_ERRORS, isUuid, parseAttachments } from '@/lib/ex-ai';
import { setVoiceLive } from '@/lib/ex-ai-voice-bridge';
import { voiceInfo, voicePhotos } from '@/lib/ex-ai-voice-search';
import { createNeuralLevels, NeuralVoiceDock, type NeuralPhase } from './NeuralVoiceDock';
import { NeuralOrb } from './NeuralOrb';
import { NeuralFrame } from './NeuralFrame';

type Fragment = VoiceFragment;
type VoicePosition = { x: number; y: number };
const VOICE_POSITION_KEY = 'ex-ai-voice-position';
const VOICE_BUTTON_SIZE = 46;

function clampVoicePosition(x: number, y: number): VoicePosition {
  return {
    x: Math.round(Math.min(Math.max(8, x), Math.max(8, window.innerWidth - VOICE_BUTTON_SIZE - 8))),
    y: Math.round(Math.min(Math.max(8, y), Math.max(8, window.innerHeight - VOICE_BUTTON_SIZE - 8))),
  };
}

function savedVoicePosition(): VoicePosition {
  const fallback = clampVoicePosition(window.innerWidth - VOICE_BUTTON_SIZE - 16, 72);
  try {
    const value: unknown = JSON.parse(localStorage.getItem(VOICE_POSITION_KEY) ?? 'null');
    if (typeof value !== 'object' || value === null) return fallback;
    const point = value as Record<string, unknown>;
    if (typeof point['x'] !== 'number' || typeof point['y'] !== 'number' || !Number.isFinite(point['x']) || !Number.isFinite(point['y'])) return fallback;
    return clampVoicePosition(point['x'], point['y']);
  } catch { return fallback; }
}

function errorText(message: string, ru: boolean) {
  if (/permission|notallowed|microphone|denied/i.test(message)) return ru
    ? 'Разреши доступ к микрофону в настройках браузера и попробуй снова.'
    : 'Permite accesul la microfon în setările browserului și încearcă din nou.';
  if (/credit|payment/i.test(message)) return AI_ERRORS.credits[ru ? 1 : 0];
  return ru ? 'Голосовой разговор прервался. Можно начать новый.' : 'Conversația vocală nu a putut continua. Poți porni una nouă.';
}

const pictureShape = (value: unknown): VoiceImageShape => (value === 'wide' || value === 'tall' ? value : 'square');

function timeLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Real-time EX AI conversation: male voice, captions, interruption, mute and immediate microphone teardown.
 * The call can be made small: it then keeps running behind a floating button while the player uses the app.
 */
export function AiVoiceButton({ ru, threadId = null, onSaved, launcher = true }: { ru: boolean; threadId?: string | null; onSaved?: (threadId: string, messages: VoiceSavedMessage[]) => void; launcher?: boolean }) {
  const prepare = useServerFn(prepareAiVoice);
  const store = useServerFn(saveAiVoiceTurns);
  const levels = useRef(createNeuralLevels()).current;
  const [mode, setMode] = useState<'visual' | 'chat'>('visual');
  const log = useRef<HTMLDivElement>(null);
  const stored = useRef(new Set<string>());
  const confirmed = useRef(new Set<string>());
  const [savedTick, setSavedTick] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const target = useRef<string | null>(threadId);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ threadId, onSaved, ru });
  latest.current = { threadId, onSaved, ru };
  const attempt = useRef(0);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [fragments, setFragments] = useState<Fragment[]>([]);
  const [position, setPosition] = useState<VoicePosition | null>(null);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [picture, setPicture] = useState<VoicePicture | null>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ id: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const voice = useLiveVoice({
    onEvent(event: LiveEvent) {
      if (event.type === 'gateway.session.created') setSeconds(15);
      if (event.type === 'session.usage.updated' || event.type === 'session.closed') {
        const value = event.usage?.seconds;
        if (typeof value === 'number' && Number.isFinite(value)) setSeconds(Math.max(15, Math.floor(value)));
      }
      if (event.type === 'app.delegation.pending') setThinking(true);
      if (event.type === 'app.closed') setThinking(false);
      // A picture asked for by voice: the text makes room for the web window, and the call keeps running.
      if (event.type === 'app.image.pending') { setPicture({ state: 'pending', shape: pictureShape(event['shape']) }); setMode('visual'); return; }
      if (event.type === 'app.image.failed') {
        setPicture(null);
        const code = event['code'] === 'refused' ? 'refused' : 'failed';
        toast.error(AI_ERRORS[code][latest.current.ru ? 1 : 0]);
        return;
      }
      if (event.type === 'app.image.ready') {
        const url = event['url']; const thread = event['threadId']; const row = event['message'];
        if (typeof url !== 'string' || !/^https:\/\//.test(url)) { setPicture(null); return; }
        setPicture({ state: 'ready', shape: pictureShape(event['shape']), url }); setMode('visual');
        if (isUuid(thread) && row && typeof row === 'object') {
          const saved = row as Record<string, unknown>;
          if (typeof saved['id'] === 'string' && typeof saved['created_at'] === 'string') {
            target.current ??= thread;
            latest.current.onSaved?.(thread, [{ id: saved['id'], role: 'assistant', body: typeof saved['body'] === 'string' ? saved['body'] : '', created_at: saved['created_at'], attachments: parseAttachments(saved['attachments']) }]);
          }
        }
        return;
      }
      // A YouTube video asked for by voice appears in the same web window; the call keeps running.
      if (event.type === 'app.video.pending') { setPicture({ state: 'pending', shape: 'wide', kind: 'video' }); setMode('visual'); return; }
      if (event.type === 'app.video.failed') { setPicture((old) => (old?.state === 'pending' && old.kind === 'video' ? null : old)); return; }
      if (event.type === 'app.video.ready') {
        const videoId = event['videoId']; const thread = event['threadId']; const row = event['message'];
        if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) { setPicture(null); return; }
        setPicture({ state: 'video', shape: 'wide', videoId, title: typeof event['title'] === 'string' ? event['title'].slice(0, 300) : 'YouTube' }); setMode('visual');
        if (isUuid(thread) && row && typeof row === 'object') {
          const saved = row as Record<string, unknown>;
          if (typeof saved['id'] === 'string' && typeof saved['created_at'] === 'string' && typeof saved['body'] === 'string') {
            target.current ??= thread;
            latest.current.onSaved?.(thread, [{ id: saved['id'], role: 'assistant', body: saved['body'], created_at: saved['created_at'] }]);
          }
        }
        return;
      }
      // Anything looked up on the internet by voice (photographs, an answer with sources) opens in the same web window.
      if (event.type === 'app.search.pending') { setPicture({ state: 'pending', shape: 'square', kind: 'search' }); setMode('visual'); return; }
      if (event.type === 'app.search.failed') { setPicture((old) => (old?.state === 'pending' && old.kind === 'search' ? null : old)); return; }
      if (event.type === 'app.search.ready') {
        const photos = voicePhotos(event['photos']); const info = voiceInfo(event['info']);
        if (event['kind'] === 'photos' && photos.length) setPicture({ state: 'photos', shape: 'square', title: typeof event['title'] === 'string' ? event['title'].slice(0, 160) : '', photos });
        else if (event['kind'] === 'info' && info) setPicture({ state: 'info', shape: 'square', info });
        else { setPicture(null); return; }
        setMode('visual');
        const thread = event['threadId']; const row = event['message'];
        if (isUuid(thread) && row && typeof row === 'object') {
          const saved = row as Record<string, unknown>;
          if (typeof saved['id'] === 'string' && typeof saved['created_at'] === 'string' && typeof saved['body'] === 'string') {
            target.current ??= thread;
            latest.current.onSaved?.(thread, [{ id: saved['id'], role: 'assistant', body: saved['body'], created_at: saved['created_at'] }]);
          }
        }
        return;
      }
      if (event.type !== 'session.input_transcript.delta' && event.type !== 'session.output_transcript.delta') return;
      const delta = typeof event['delta'] === 'string' ? event['delta'] : '';
      if (!delta) return;
      const role: Fragment['role'] = event.type === 'session.input_transcript.delta' ? 'user' : 'assistant';
      const start = typeof event['start_ms'] === 'number' ? event['start_ms'] : 0;
      setThinking(false);
      setFragments((old) => [...old, { id: crypto.randomUUID(), role, text: delta, start, order: Date.now() + Math.random() }].slice(-400));
    },
  });

  useEffect(() => {
    setPosition(savedVoicePosition());
    const fitToScreen = () => setPosition((old) => old ? clampVoicePosition(old.x, old.y) : old);
    window.addEventListener('resize', fitToScreen);
    return () => window.removeEventListener('resize', fitToScreen);
  }, []);

  useEffect(() => () => { if (leave.current) clearTimeout(leave.current); }, []);
  useEffect(() => {
    if (!position) return;
    try { localStorage.setItem(VOICE_POSITION_KEY, JSON.stringify(position)); } catch { /* Dragging still works when storage is unavailable. */ }
  }, [position]);

  const captions = useMemo(() => voiceTurns(fragments), [fragments]);

  /** Spoken turns become normal chat messages: each finished turn is stored at once, the rest when the call ends. */
  const persist = (rows: VoiceTurn[], final: boolean) => {
    const fresh = voiceTurnsToSave(rows, stored.current, final);
    if (!fresh.length) return;
    for (const turn of fresh) stored.current.add(turn.id);
    queue.current = queue.current.then(async () => {
      for (let at = 0; at < fresh.length; at += VOICE_TURNS_MAX) {
        try {
          const batch = fresh.slice(at, at + VOICE_TURNS_MAX);
          const reply = await store({ data: { threadId: target.current, ru: latest.current.ru, turns: batch.map(({ role, text }) => ({ role, text })) } });
          if (!reply || 'error' in reply) continue;
          target.current = reply.threadId;
          for (const turn of batch) confirmed.current.add(turn.id);
          setSavedTick((value) => value + 1);
          latest.current.onSaved?.(reply.threadId, reply.messages);
        } catch { /* The call keeps going; these turns simply stay out of the saved chat. */ }
      }
    });
  };
  const rows = useRef(captions);
  rows.current = captions;
  useEffect(() => { persist(captions, false); }, [captions]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (voice.status === 'closed') persist(rows.current, true); }, [voice.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === 'chat' && log.current) log.current.scrollTop = log.current.scrollHeight; }, [captions, mode]);
  // The text chat shows what is being said right now, until those words are stored as normal messages.
  useEffect(() => {
    if (!open || voice.status !== 'connected') { setVoiceLive(null); return; }
    setVoiceLive({ threadId: target.current, turns: captions.filter((turn) => !confirmed.current.has(turn.id) && turn.text.trim().length > 0), thinking });
  }, [captions, savedTick, open, voice.status, thinking]);
  useEffect(() => () => setVoiceLive(null), []);
  // A call that ends while it is small has no page left to show: the floating button goes back to normal.
  useEffect(() => { if (minimized && voice.status === 'closed') { setMinimized(false); setOpen(false); } }, [minimized, voice.status]);

  const canStart = voice.status === 'idle' || voice.status === 'closed';
  const begin = async () => {
    if (preparing || !canStart) return;
    const current = ++attempt.current;
    if (leave.current) { clearTimeout(leave.current); leave.current = null; }
    setLeaving(false);
    stored.current = new Set(); confirmed.current = new Set(); target.current = latest.current.threadId;
    setPreparing(true); setOpen(true); setMinimized(false); setMode('visual'); setThinking(false); setSeconds(0); setFragments([]); setPicture(null);
    try {
      const reply = await prepare();
      if (current !== attempt.current) return;
      if ('error' in reply) {
        toast.error(reply.error === 'credits' ? AI_ERRORS.credits[ru ? 1 : 0] : AI_ERRORS.failed[ru ? 1 : 0]);
        setOpen(false);
        return;
      }
      voice.start(`/api/live?ticket=${encodeURIComponent(reply.token)}&lang=${ru ? 'ru' : 'ro'}${isUuid(latest.current.threadId) ? `&thread=${latest.current.threadId}` : ''}`);
    } catch {
      if (current !== attempt.current) return;
      toast.error(AI_ERRORS.failed[ru ? 1 : 0]);
      setOpen(false);
    } finally {
      if (current === attempt.current) setPreparing(false);
    }
  };
  /**
   * Stop / Exit: voice, microphone and connection end at once, the lights fade out and the text chat returns.
   * Only the call is ended: an answer or picture the text chat is still preparing keeps running and appears there.
   */
  const close = () => {
    if (leaving) return;
    persist(rows.current, true);
    attempt.current++; voice.stop(); setPreparing(false); setThinking(false); setMinimized(false); setLeaving(true);
    leave.current = setTimeout(() => { leave.current = null; setLeaving(false); setOpen(false); }, 480);
  };
  const phase: NeuralPhase = leaving || voice.status === 'stopping' ? 'off'
    : preparing || voice.status === 'connecting' ? 'connecting'
      : voice.status === 'connected' ? (thinking ? 'thinking' : 'live') : 'ended';
  const status = preparing ? (ru ? 'Подготавливаю разговор…' : 'Pregătesc conversația…')
    : voice.status === 'connecting' ? (ru ? 'Подключаюсь…' : 'Se conectează…')
      : voice.status === 'stopping' ? (ru ? 'Останавливаю…' : 'Se oprește…')
        : voice.status === 'closed' ? (ru ? 'Разговор завершён' : 'Conversația s-a încheiat')
          : thinking ? (ru ? 'EX AI думает…' : 'EX AI se gândește…')
            : voice.muted ? (ru ? 'Микрофон выключен' : 'Microfonul este oprit') : (ru ? 'Говори свободно — я слушаю' : 'Vorbește natural — te ascult');

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!position || event.button !== 0) return;
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, originX: position.x, originY: position.y, moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Some browsers do not expose pointer capture. */ }
  };
  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.moved && Math.hypot(dx, dy) < 6) return;
    current.moved = true;
    setDragging(true);
    setPosition(clampVoicePosition(current.originX + dx, current.originY + dy));
    event.preventDefault();
  };
  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    suppressClick.current = current.moved;
    drag.current = null;
    setDragging(false);
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* Pointer capture may already be released. */ }
  };
  const cancelDrag = () => { drag.current = null; setDragging(false); };

  return <>
    {position && (open ? minimized : launcher) && <button
      type="button"
      className="exai-round exai-voice-launcher"
      data-live={open}
      aria-label={open ? (ru ? 'Открыть голосовой разговор' : 'Deschide conversația vocală') : 'Vorbește cu EX AI'}
      title={ru ? 'Перетащи кнопку в удобное место' : 'Trage butonul unde vrei pe ecran'}
      data-dragging={dragging}
      style={{ left: position.x, top: position.y }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={cancelDrag}
      onClick={(event) => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); return; } if (open) setMinimized(false); else void begin(); }}
      disabled={!open && (preparing || !canStart)}
    ><svg className="exai-voice-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M7 13v6M13 5v22M19 9v14M25 13v6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" /></svg></button>}
    <audio ref={voice.audioRef} controls className="exai-voice-audio" aria-label={ru ? 'Vocea EX AI' : 'Vocea EX AI'} />
    {open && !minimized && <div className="exai-voice" data-leaving={leaving} data-mode={mode} role="dialog" aria-modal="true" aria-label={ru ? 'Голосовой разговор EX AI' : 'Conversație vocală EX AI'}>
      <header className="exai-voice-top"><button type="button" className="exai-voice-min" aria-label={ru ? 'Свернуть и продолжить в приложении' : 'Micșorează și continuă în aplicație'} disabled={leaving || voice.status !== 'connected'} onClick={() => setMinimized(true)}><ChevronDown /></button><strong>EX AI</strong><span>NEURAL VOICE</span></header>
      <div className="exai-voice-body" onClick={() => setMode((old) => (old === 'visual' ? 'chat' : 'visual'))}>
        {mode === 'visual' ? <div className="exai-voice-stage" data-picture={picture !== null}>
          <NeuralOrb phase={phase} levels={levels} bare={picture !== null} />
          {picture && <NeuralFrame picture={picture} ru={ru} onClose={() => setPicture(null)} />}
          {!picture && <h2>{status}</h2>}
          {!picture && captions.length > 0 && <p className="exai-voice-line" data-role={captions.at(-1)?.role} aria-live="polite">{(captions.at(-1)?.text ?? '').length > 150 ? `…${(captions.at(-1)?.text ?? '').slice(-150)}` : captions.at(-1)?.text}</p>}
          {!picture && seconds > 0 && <small className="exai-voice-time"><AudioLines />{timeLabel(seconds)}</small>}
        </div> : <div ref={log} className="exai-voice-captions" aria-live="polite">
          <p className="exai-voice-status">{status}{seconds > 0 && <> · {timeLabel(seconds)}</>}</p>
          {captions.map((row, index) => <p key={row.id} data-role={row.role} data-live={voice.status === 'connected' && index === captions.length - 1}><strong>{row.role === 'user' ? (ru ? 'Ты' : 'Tu') : 'EX AI'}</strong><span>{row.text}</span></p>)}
          {!captions.length && <p className="exai-voice-none">{ru ? 'Здесь появится разговор. Он сохраняется в чате.' : 'Aici apare conversația. Se salvează în chat.'}</p>}
        </div>}
        {voice.error && <p role="alert" className="exai-voice-error">{errorText(voice.error, ru)}</p>}
        <button type="button" className="exai-voice-switch" aria-pressed={mode === 'chat'}>{mode === 'visual' ? (ru ? 'Нажми на экран — разговор' : 'Atinge ecranul — conversația') : (ru ? 'Нажми на экран — эффекты' : 'Atinge ecranul — efectele')}</button>
      </div>
      {voice.playbackBlocked && <button type="button" className="exai-voice-resume" onClick={voice.resumePlayback}><Play />{ru ? 'Включить голос' : 'Redă vocea'}</button>}
      {canStart && !preparing && !leaving && <button type="button" className="exai-voice-retry" onClick={() => void begin()}><RotateCcw />{ru ? 'Начать снова' : 'Pornește din nou'}</button>}
      <div className="exai-voice-controls">
        <NeuralVoiceDock phase={phase} micMuted={voice.muted} streams={voice.streams} levels={levels}>
          <button type="button" className="neural-btn" data-kind="mic" aria-label={voice.muted ? (ru ? 'Включить микрофон' : 'Pornește microfonul') : (ru ? 'Временно выключить микрофон' : 'Oprește microfonul temporar')} aria-pressed={voice.muted} disabled={voice.status !== 'connected' || leaving} onClick={() => voice.setMuted(!voice.muted)}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="18" y="7" width="12" height="21" rx="6" /><path d="M12 22v2a12 12 0 0 0 24 0v-2M24 36v6M16.5 42h15" />{voice.muted && <path d="M9 8l30 32" />}</svg>
            <small>{ru ? 'Микрофон' : 'Microfon'}</small>
          </button>
          <button type="button" className="neural-btn" data-kind="stop" aria-label={ru ? 'Завершить разговор' : 'Încheie conversația'} disabled={leaving} onClick={close}><i /></button>
          <button type="button" className="neural-btn" data-kind="exit" aria-label={ru ? 'Выйти из голосового разговора' : 'Ieși din conversația vocală'} disabled={leaving} onClick={close}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M27 15v-3a4 4 0 0 0-4-4H13a4 4 0 0 0-4 4v24a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-3" /><path d="M19 24h20M32 16l8 8-8 8" /></svg>
            <small>{ru ? 'Выход' : 'Ieșire'}</small>
          </button>
        </NeuralVoiceDock>
      </div>
    </div>}
  </>;
}
