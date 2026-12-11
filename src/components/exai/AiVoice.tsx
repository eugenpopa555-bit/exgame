import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AudioLines, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useLiveVoice, type LiveEvent } from '@/hooks/use-live-voice';
import { prepareAiVoice } from '@/lib/ex-ai.functions';
import { AI_ERRORS } from '@/lib/ex-ai';
import face from '@/assets/ex-ai-logo.webp.asset.json';
import { NeuralVoiceDock, type NeuralPhase } from './NeuralVoiceDock';

type Fragment = { id: string; role: 'user' | 'assistant'; text: string; start: number; order: number };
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
  return ru ? 'Conversația vocală nu a putut continua. Poți porni una nouă.' : 'Conversația vocală nu a putut continua. Poți porni una nouă.';
}

function timeLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Real-time EX AI conversation: male voice, captions, interruption, mute and immediate microphone teardown. */
export function AiVoiceButton({ ru }: { ru: boolean }) {
  const prepare = useServerFn(prepareAiVoice);
  const attempt = useRef(0);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [fragments, setFragments] = useState<Fragment[]>([]);
  const [position, setPosition] = useState<VoicePosition | null>(null);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [soundOff, setSoundOff] = useState(false);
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
    const audio = voice.audioRef.current;
    if (audio) audio.muted = soundOff;
  }, [soundOff, voice.audioRef]);

  useEffect(() => {
    if (!position) return;
    try { localStorage.setItem(VOICE_POSITION_KEY, JSON.stringify(position)); } catch { /* Dragging still works when storage is unavailable. */ }
  }, [position]);

  const captions = useMemo(() => {
    const rows: { id: string; role: 'user' | 'assistant'; text: string }[] = [];
    for (const part of [...fragments].sort((a, b) => a.start - b.start || a.order - b.order)) {
      const last = rows.at(-1);
      if (last?.role === part.role) last.text += part.text;
      else rows.push({ id: part.id, role: part.role, text: part.text });
    }
    return rows;
  }, [fragments]);

  const canStart = voice.status === 'idle' || voice.status === 'closed';
  const begin = async () => {
    if (preparing || !canStart) return;
    const current = ++attempt.current;
    if (leave.current) { clearTimeout(leave.current); leave.current = null; }
    setLeaving(false); setSoundOff(false);
    setPreparing(true); setOpen(true); setThinking(false); setSeconds(0); setFragments([]);
    try {
      const reply = await prepare();
      if (current !== attempt.current) return;
      if ('error' in reply) {
        toast.error(reply.error === 'credits' ? AI_ERRORS.credits[ru ? 1 : 0] : AI_ERRORS.failed[ru ? 1 : 0]);
        setOpen(false);
        return;
      }
      voice.start(`/api/live?ticket=${encodeURIComponent(reply.token)}&lang=${ru ? 'ru' : 'ro'}`);
    } catch {
      if (current !== attempt.current) return;
      toast.error(AI_ERRORS.failed[ru ? 1 : 0]);
      setOpen(false);
    } finally {
      if (current === attempt.current) setPreparing(false);
    }
  };
  /** Stop: voice, microphone and connection end at once; the lights fade out and the text chat returns. Text-chat work is untouched. */
  const close = () => {
    if (leaving) return;
    attempt.current++; voice.stop(); setPreparing(false); setThinking(false); setLeaving(true);
    leave.current = setTimeout(() => { leave.current = null; setLeaving(false); setSoundOff(false); setOpen(false); }, 480);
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
    {!open && position && <button
      type="button"
      className="exai-round exai-voice-launcher"
      aria-label="Vorbește cu EX AI"
      title={ru ? 'Перетащи кнопку в удобное место' : 'Trage butonul unde vrei pe ecran'}
      data-dragging={dragging}
      style={{ left: position.x, top: position.y }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={cancelDrag}
      onClick={(event) => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); return; } void begin(); }}
      disabled={preparing || !canStart}
    ><svg className="exai-voice-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M7 13v6M13 5v22M19 9v14M25 13v6" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" /></svg></button>}
    <audio ref={voice.audioRef} controls className="exai-voice-audio" aria-label={ru ? 'Vocea EX AI' : 'Vocea EX AI'} />
    {open && <div className="exai-voice" data-leaving={leaving} role="dialog" aria-modal="true" aria-label={ru ? 'Голосовой разговор EX AI' : 'Conversație vocală EX AI'}>
      <header className="exai-voice-top"><strong>EX AI</strong><span>NEURAL VOICE</span></header>
      <div className="exai-voice-stage">
        <div className="exai-voice-orb" data-active={voice.status === 'connected'}><span /><span /><img src={face.url} alt="EX AI" width={720} height={252} /></div>
        <h2>{status}</h2>
        <p>{ru ? 'Спокойный мужской голос. Меня можно перебить в любой момент.' : 'Voce masculină, calmă. Mă poți întrerupe oricând.'}</p>
        {seconds > 0 && <small className="exai-voice-time"><AudioLines />{timeLabel(seconds)}</small>}
      </div>
      <div className="exai-voice-captions" aria-live="polite">
        {captions.slice(-8).map((row) => <p key={row.id} data-role={row.role}><strong>{row.role === 'user' ? (ru ? 'Ты' : 'Tu') : 'EX AI'}</strong><span>{row.text}</span></p>)}
        {voice.error && <p role="alert" className="exai-voice-error">{errorText(voice.error, ru)}</p>}
      </div>
      {voice.playbackBlocked && <button type="button" className="exai-voice-resume" onClick={voice.resumePlayback}><Play />{ru ? 'Включить голос' : 'Redă vocea'}</button>}
      {canStart && !preparing && !leaving && <button type="button" className="exai-voice-retry" onClick={() => void begin()}><RotateCcw />{ru ? 'Начать снова' : 'Pornește din nou'}</button>}
      <div className="exai-voice-controls">
        <NeuralVoiceDock phase={phase} micMuted={voice.muted} soundOff={soundOff} streams={voice.streams}>
          <button type="button" className="neural-btn" data-kind="mic" aria-label={voice.muted ? (ru ? 'Включить микрофон' : 'Pornește microfonul') : (ru ? 'Временно выключить микрофон' : 'Oprește microfonul temporar')} aria-pressed={voice.muted} disabled={voice.status !== 'connected' || leaving} onClick={() => voice.setMuted(!voice.muted)}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="18" y="7" width="12" height="21" rx="6" /><path d="M12 22v2a12 12 0 0 0 24 0v-2M24 36v6M16.5 42h15" />{voice.muted && <path d="M9 8l30 32" />}</svg>
            <small>{ru ? 'Микрофон' : 'Microfon'}</small>
          </button>
          <button type="button" className="neural-btn" data-kind="stop" aria-label={ru ? 'Завершить разговор' : 'Încheie conversația'} disabled={leaving} onClick={close}><i /></button>
          <button type="button" className="neural-btn" data-kind="sound" aria-label={soundOff ? (ru ? 'Включить звук EX AI' : 'Pornește sunetul EX AI') : (ru ? 'Выключить звук EX AI' : 'Oprește sunetul EX AI')} aria-pressed={soundOff} disabled={voice.status !== 'connected' || leaving} onClick={() => setSoundOff((value) => !value)}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M27 15v-3a4 4 0 0 0-4-4H13a4 4 0 0 0-4 4v24a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-3" /><path d="M19 24h20M32 16l8 8-8 8" />{soundOff && <path d="M9 8l30 32" />}</svg>
            <small>{ru ? 'Звук AI' : 'Sunet AI'}</small>
          </button>
        </NeuralVoiceDock>
      </div>
    </div>}
  </>;
}
