import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeftRight, ChevronDown, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { toast } from 'sonner';
import { useLiveVoice } from '@/hooks/use-live-voice';
import { prepareAiTranslate } from '@/lib/ex-ai.functions';
import { TRANSLATE_LANGS, translateLines, translatePair, type TranslateFragment, type TranslateLang, type TranslatePair } from '@/lib/ex-ai-translate';
import { setTranslateOpen } from '@/lib/ex-ai-translate-bridge';
import { AI_ERRORS } from '@/lib/ex-ai';
import { createNeuralLevels, NeuralVoiceDock, type NeuralPhase } from './NeuralVoiceDock';

const TRANSLATE_POSITION_KEY = 'ex-ai-translate-position';
const TRANSLATE_PAIR_KEY = 'ex-ai-translate-pair';
const TRANSLATE_VOICE_KEY = 'ex-ai-translate-voice';
const BUTTON_SIZE = 46;

/** The pair chosen last time, so the player does not pick the same languages every day. */
function savedPair(ru: boolean): TranslatePair {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(TRANSLATE_PAIR_KEY) ?? 'null');
    if (typeof value === 'object' && value !== null) {
      const pair = value as Record<string, unknown>;
      return translatePair(pair['mine'], pair['theirs'], ru);
    }
  } catch { /* A broken saved choice falls back to the app language. */ }
  return translatePair(null, null, ru);
}

function langLabel(code: TranslateLang, ru: boolean) {
  const lang = TRANSLATE_LANGS.find((item) => item.code === code);
  return lang ? (ru ? lang.ru : lang.ro) : code;
}

/** The people around the player most often speak English, so it leads their list. */
const THEIR_LANGS = [...TRANSLATE_LANGS].sort((a, b) => Number(b.code === 'en') - Number(a.code === 'en'));

type Position = { x: number; y: number };

function clampPosition(x: number, y: number): Position {
  return {
    x: Math.round(Math.min(Math.max(8, x), Math.max(8, window.innerWidth - BUTTON_SIZE - 8))),
    y: Math.round(Math.min(Math.max(8, y), Math.max(8, window.innerHeight - BUTTON_SIZE - 8))),
  };
}

/** The translator sits in the same right-hand column, just under the voice button. */
function savedPosition(): Position {
  const fallback = clampPosition(window.innerWidth - BUTTON_SIZE - 16, 130);
  try {
    const value: unknown = JSON.parse(localStorage.getItem(TRANSLATE_POSITION_KEY) ?? 'null');
    if (typeof value !== 'object' || value === null) return fallback;
    const point = value as Record<string, unknown>;
    if (typeof point['x'] !== 'number' || typeof point['y'] !== 'number' || !Number.isFinite(point['x']) || !Number.isFinite(point['y'])) return fallback;
    return clampPosition(point['x'], point['y']);
  } catch { return fallback; }
}

function errorText(message: string, ru: boolean) {
  if (/permission|notallowed|microphone|denied/i.test(message)) return ru
    ? 'Разреши доступ к микрофону в настройках браузера и попробуй снова.'
    : 'Permite accesul la microfon în setările browserului și încearcă din nou.';
  if (/credit|payment/i.test(message)) return AI_ERRORS.credits[ru ? 1 : 0];
  return ru ? 'Переводчик прервался. Можно начать заново.' : 'Traducătorul s-a oprit. Poți porni unul nou.';
}

/**
 * A round button beside the voice one: it listens to the speech around the player and writes
 * the translation on the screen. The spoken translation stays off until the player asks for it.
 */
export function AiTranslateButton({ ru }: { ru: boolean }) {
  const prepare = useServerFn(prepareAiTranslate);
  const levels = useRef(createNeuralLevels()).current;
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [fragments, setFragments] = useState<TranslateFragment[]>([]);
  const [position, setPosition] = useState<Position | null>(null);
  const [dragging, setDragging] = useState(false);
  // Talking back only works when the other person hears the translation, so the voice starts on.
  const [speaking, setSpeaking] = useState(true);
  const [picking, setPicking] = useState(false);
  const [pair, setPair] = useState<TranslatePair>(() => translatePair(null, null, ru));
  const attempt = useRef(0);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ id: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const latest = useRef({ ru, pair });
  latest.current = { ru, pair };

  const voice = useLiveVoice({
    onEvent(event) {
      if (event.type !== 'session.input_transcript.delta' && event.type !== 'session.output_transcript.delta') return;
      const delta = typeof event['delta'] === 'string' ? event['delta'] : '';
      if (!delta) return;
      const role: TranslateFragment['role'] = event.type === 'session.input_transcript.delta' ? 'user' : 'assistant';
      const start = typeof event['start_ms'] === 'number' ? event['start_ms'] : 0;
      setFragments((old) => [...old, { id: crypto.randomUUID(), role, text: delta, start, order: Date.now() + Math.random() }].slice(-400));
    },
  });

  useEffect(() => {
    setPosition(savedPosition());
    setPair(savedPair(latest.current.ru));
    try { if (localStorage.getItem(TRANSLATE_VOICE_KEY) === 'off') setSpeaking(false); } catch { /* The voice simply stays on. */ }
    const fitToScreen = () => setPosition((old) => (old ? clampPosition(old.x, old.y) : old));
    window.addEventListener('resize', fitToScreen);
    return () => window.removeEventListener('resize', fitToScreen);
  }, []);

  useEffect(() => () => { if (leave.current) clearTimeout(leave.current); }, []);
  useEffect(() => {
    if (!position) return;
    try { localStorage.setItem(TRANSLATE_POSITION_KEY, JSON.stringify(position)); } catch { /* Dragging still works when storage is unavailable. */ }
  }, [position]);
  useEffect(() => { setTranslateOpen(open); }, [open]);
  useEffect(() => () => setTranslateOpen(false), []);
  // The translation stays on the screen by default; the player can ask to hear it too.
  useEffect(() => { if (voice.audioRef.current) voice.audioRef.current.muted = !speaking; }, [speaking, voice.audioRef]);
  useEffect(() => { if (minimized && voice.status === 'closed') { setMinimized(false); setOpen(false); } }, [minimized, voice.status]);

  const lines = useMemo(() => translateLines(fragments), [fragments]);
  const canStart = voice.status === 'idle' || voice.status === 'closed';

  const begin = async () => {
    if (preparing || !canStart) return;
    const current = ++attempt.current;
    if (leave.current) { clearTimeout(leave.current); leave.current = null; }
    setLeaving(false);
    setPicking(false); setPreparing(true); setOpen(true); setMinimized(false); setFragments([]);
    try { localStorage.setItem(TRANSLATE_PAIR_KEY, JSON.stringify(latest.current.pair)); } catch { /* The choice still works for this session. */ }
    try {
      const reply = await prepare();
      if (current !== attempt.current) return;
      if ('error' in reply) {
        toast.error(reply.error === 'limit'
          ? (latest.current.ru ? 'Лимит переводчика на сегодня исчерпан. Попробуй завтра.' : 'Ai folosit toate traducătorile de azi. Revine mâine.')
          : reply.error === 'credits' ? AI_ERRORS.credits[latest.current.ru ? 1 : 0] : AI_ERRORS.failed[latest.current.ru ? 1 : 0]);
        setOpen(false);
        return;
      }
      voice.start(`/api/live?ticket=${encodeURIComponent(reply.token)}&lang=${latest.current.ru ? 'ru' : 'ro'}&mode=translate&mine=${latest.current.pair.mine}&theirs=${latest.current.pair.theirs}`);
    } catch {
      if (current !== attempt.current) return;
      toast.error(AI_ERRORS.failed[latest.current.ru ? 1 : 0]);
      setOpen(false);
    } finally {
      if (current === attempt.current) setPreparing(false);
    }
  };

  const close = () => {
    if (leaving) return;
    attempt.current++; voice.stop(); setPreparing(false); setMinimized(false); setLeaving(true);
    leave.current = setTimeout(() => { leave.current = null; setLeaving(false); setOpen(false); }, 480);
  };

  const choose = (side: keyof TranslatePair, code: TranslateLang) => setPair((old) => {
    // Picking the language of the other side swaps the two instead of leaving both the same.
    if (side === 'mine') return { mine: code, theirs: code === old.theirs ? old.mine : old.theirs };
    return { theirs: code, mine: code === old.mine ? old.theirs : old.mine };
  });
  const toggleVoice = () => setSpeaking((value) => {
    try { localStorage.setItem(TRANSLATE_VOICE_KEY, value ? 'off' : 'on'); } catch { /* The switch still works for this session. */ }
    return !value;
  });
  const pairLabel = `${langLabel(pair.mine, ru)} ⇄ ${langLabel(pair.theirs, ru)}`;

  const phase: NeuralPhase = leaving || voice.status === 'stopping' ? 'off'
    : preparing || voice.status === 'connecting' ? 'connecting'
      : voice.status === 'connected' ? 'live' : 'ended';
  const status = preparing ? (ru ? 'Готовлю переводчик…' : 'Pregătesc traducătorul…')
    : voice.status === 'connecting' ? (ru ? 'Подключаюсь…' : 'Se conectează…')
      : voice.status === 'stopping' ? (ru ? 'Останавливаю…' : 'Se oprește…')
        : voice.status === 'closed' ? (ru ? 'Перевод завершён' : 'Traducerea s-a oprit')
          : voice.muted ? (ru ? 'Микрофон выключен' : 'Microfonul este oprit')
            : (ru ? `Слушаю: ${pairLabel}` : `Ascult: ${pairLabel}`);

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
    setPosition(clampPosition(current.originX + dx, current.originY + dy));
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
    {position && (open ? minimized : true) && <button
      type="button"
      className="exai-round exai-voice-launcher exai-translate-launcher"
      data-live={open}
      aria-label={open ? (ru ? 'Открыть переводчик' : 'Deschide traducătorul') : (ru ? 'Переводчик' : 'Traducător EX AI')}
      title={ru ? 'Перетащи кнопку в удобное место' : 'Trage butonul unde vrei pe ecran'}
      data-dragging={dragging}
      style={{ left: position.x, top: position.y }}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={cancelDrag}
      onClick={(event) => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); return; } if (open) setMinimized(false); else { setOpen(true); setPicking(true); } }}
      disabled={!open && (preparing || !canStart)}
    ><svg className="exai-voice-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M4 9h13M10.5 7v14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /><path d="M16 27l5-11 5 11M17.6 23.5h6.8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
    <audio ref={voice.audioRef} controls className="exai-voice-audio" aria-label={ru ? 'Голос переводчика' : 'Vocea traducătorului'} />
    {open && picking && <div className="exai-voice" role="dialog" aria-modal="true" aria-label={ru ? 'Языки переводчика' : 'Limbile traducătorului'}>
      <header className="exai-voice-top"><button type="button" className="exai-voice-min" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => { setPicking(false); setOpen(false); }}><X /></button><strong>EX AI</strong><span>{ru ? 'ПЕРЕВОДЧИК' : 'TRADUCĂTOR'}</span></header>
      <div className="exai-translate-pick">
        <h3>{ru ? 'Мой язык' : 'Limba mea'}</h3>
        <div className="exai-translate-langs" role="group" aria-label={ru ? 'Мой язык' : 'Limba mea'}>
          {TRANSLATE_LANGS.map((lang) => <button key={lang.code} type="button" aria-pressed={pair.mine === lang.code} onClick={() => choose('mine', lang.code)}>{ru ? lang.ru : lang.ro}</button>)}
        </div>
        <button type="button" className="exai-translate-swap" aria-label={ru ? 'Поменять языки местами' : 'Schimbă limbile între ele'} onClick={() => setPair((old) => ({ mine: old.theirs, theirs: old.mine }))}><ArrowLeftRight /></button>
        <h3>{ru ? 'Язык собеседника' : 'Limba lor'}</h3>
        <div className="exai-translate-langs" role="group" aria-label={ru ? 'Язык собеседника' : 'Limba lor'}>
          {THEIR_LANGS.map((lang) => <button key={lang.code} type="button" aria-pressed={pair.theirs === lang.code} onClick={() => choose('theirs', lang.code)}>{ru ? lang.ru : lang.ro}</button>)}
        </div>
        <p className="exai-translate-hint">{ru ? 'Говорите по очереди: он переводит их слова на твой язык, а твои — на их язык.' : 'Vorbiți pe rând: el traduce ce spun ei în limba ta, iar ce spui tu în limba lor.'}</p>
        <button type="button" className="exai-voice-switch" aria-pressed={speaking} onClick={toggleVoice}>
          {speaking ? <Volume2 /> : <VolumeX />}{ru ? 'Перевод голосом' : 'Traducere cu voce'}
        </button>
        <button type="button" className="exai-voice-retry" onClick={() => void begin()}><Play />{ru ? `Начать: ${pairLabel}` : `Pornește: ${pairLabel}`}</button>
      </div>
    </div>}
    {open && !picking && !minimized && <div className="exai-voice" data-leaving={leaving} role="dialog" aria-modal="true" aria-label={ru ? 'Переводчик EX AI' : 'Traducător EX AI'}>
      <header className="exai-voice-top"><button type="button" className="exai-voice-min" aria-label={ru ? 'Свернуть и продолжить в приложении' : 'Micșorează și continuă în aplicație'} disabled={leaving || voice.status !== 'connected'} onClick={() => setMinimized(true)}><ChevronDown /></button><strong>EX AI</strong><span>{ru ? 'ПЕРЕВОДЧИК' : 'TRADUCĂTOR'}</span></header>
      <div className="exai-voice-body">
        <div className="exai-voice-captions" aria-live="polite">
          <p className="exai-voice-status">{status}</p>
          {lines.map((line) => <p key={line.id} className="exai-translate-line">{line.original && <small>{line.original}</small>}<span>{line.text}</span></p>)}
          {!lines.length && <p className="exai-voice-none">{ru ? 'Здесь появится перевод. Говорите по очереди.' : 'Aici apare traducerea. Vorbiți pe rând.'}</p>}
        </div>
        {voice.error && <p role="alert" className="exai-voice-error">{errorText(voice.error, ru)}</p>}
        <button type="button" className="exai-voice-switch" aria-pressed={speaking} onClick={toggleVoice}>
          {speaking ? <Volume2 /> : <VolumeX />}{ru ? 'Перевод голосом' : 'Traducere cu voce'}
        </button>
      </div>
      {voice.playbackBlocked && <button type="button" className="exai-voice-resume" onClick={voice.resumePlayback}><Play />{ru ? 'Включить голос' : 'Redă vocea'}</button>}
      {canStart && !preparing && !leaving && <button type="button" className="exai-voice-retry" onClick={() => void begin()}><RotateCcw />{ru ? 'Начать снова' : 'Pornește din nou'}</button>}
      <div className="exai-voice-controls">
        <NeuralVoiceDock phase={phase} micMuted={voice.muted} streams={voice.streams} levels={levels}>
          <button type="button" className="neural-btn" data-kind="mic" aria-label={voice.muted ? (ru ? 'Включить микрофон' : 'Pornește microfonul') : (ru ? 'Временно выключить микрофон' : 'Oprește microfonul temporar')} aria-pressed={voice.muted} disabled={voice.status !== 'connected' || leaving} onClick={() => voice.setMuted(!voice.muted)}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="18" y="7" width="12" height="21" rx="6" /><path d="M12 22v2a12 12 0 0 0 24 0v-2M24 36v6M16.5 42h15" />{voice.muted && <path d="M9 8l30 32" />}</svg>
            <small>{ru ? 'Микрофон' : 'Microfon'}</small>
          </button>
          <button type="button" className="neural-btn" data-kind="stop" aria-label={ru ? 'Завершить перевод' : 'Încheie traducerea'} disabled={leaving} onClick={close}><i /></button>
          <button type="button" className="neural-btn" data-kind="exit" aria-label={ru ? 'Выйти из переводчика' : 'Ieși din traducător'} disabled={leaving} onClick={close}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M27 15v-3a4 4 0 0 0-4-4H13a4 4 0 0 0-4 4v24a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-3" /><path d="M19 24h20M32 16l8 8-8 8" /></svg>
            <small>{ru ? 'Выход' : 'Ieșire'}</small>
          </button>
        </NeuralVoiceDock>
      </div>
    </div>}
  </>;
}
