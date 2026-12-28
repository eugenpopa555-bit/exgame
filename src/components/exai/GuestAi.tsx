import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUp, AudioLines, Languages, Play, RotateCcw, SquarePen } from 'lucide-react';
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from '@/components/ai-elements/prompt-input';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { useLiveVoice } from '@/hooks/use-live-voice';
import { aiShownBody, readEvents, type AiErrorCode } from '@/lib/ex-ai';
import { guestTranslateOpen, prepareGuestTranslate } from '@/lib/guest-translate.functions';
import { GUEST_HISTORY_MAX, GUEST_TEXT_MAX, type GuestTurn, type GuestUi } from '@/lib/guest-translate';
import face from '@/assets/ex-ai-logo.webp.asset.json';
import { phoneUi } from './GuestTranslate';
import { createNeuralLevels, NeuralVoiceDock, type NeuralPhase } from './NeuralVoiceDock';

const CHAT_KEY = 'ex-guest-ai-chat';
const KEEP = 60;
type Line = GuestTurn & { id: string };
export type Words = (ro: string, ru: string, en: string) => string;

export const GUEST_ERRORS: Record<AiErrorCode, [string, string, string]> = {
  limit: ['Limita de mesaje de azi a fost atinsă. Revino mâine.', 'Лимит сообщений на сегодня исчерпан. Возвращайся завтра.', "Today's message limit has been reached. Come back tomorrow."],
  image_limit: ['Imaginile nu sunt disponibile aici.', 'Изображения здесь недоступны.', 'Pictures are not available here.'],
  credits: ['EX AI este oprit temporar. Încearcă mai târziu.', 'EX AI временно остановлен. Попробуй позже.', 'EX AI is paused for now. Try again later.'],
  busy: ['EX AI este foarte ocupat acum. Încearcă din nou peste puțin timp.', 'EX AI сейчас очень занят. Попробуй чуть позже.', 'EX AI is very busy right now. Try again in a moment.'],
  refused: ['Nu pot ajuta cu această cerere.', 'Я не могу помочь с этим запросом.', "I can't help with this request."],
  failed: ['Nu am putut răspunde. Încearcă din nou.', 'Не удалось ответить. Попробуй ещё раз.', 'I could not answer. Try again.'],
};

/**
 * The spoken conversation with EX AI for a visitor without an account. It runs on a ticket from
 * the link, so nothing is remembered or saved on a server; what was said goes back to the page.
 */
export type VoiceTicket = { token: string } | { error: 'closed' | 'credits' | 'limit' | 'failed' };
export function GuestVoice({ prepare, ui, T, onClose, onTranscript, indicator }: { prepare: () => Promise<VoiceTicket>; ui: GuestUi; T: Words; onClose: (turns: GuestTurn[]) => void; onTranscript?: (text: string) => void; indicator?: ReactNode }) {
  const levels = useRef(createNeuralLevels()).current;
  const [turns, setTurns] = useState<Line[]>([]);
  const said = useRef<Line[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const attempt = useRef(0);
  const started = useRef(false);

  const voice = useLiveVoice({
    onEvent(event) {
      if (event.type !== 'session.input_transcript.delta' && event.type !== 'session.output_transcript.delta') return;
      const delta = typeof event['delta'] === 'string' ? event['delta'] : '';
      if (!delta) return;
      const role: GuestTurn['role'] = event.type === 'session.input_transcript.delta' ? 'user' : 'assistant';
      const last = said.current.at(-1);
      said.current = last && last.role === role
        ? [...said.current.slice(0, -1), { ...last, text: last.text + delta }]
        : [...said.current, { id: crypto.randomUUID(), role, text: delta }].slice(-80);
      setTurns(said.current);
      if (role === 'user') onTranscript?.(said.current.at(-1)?.text ?? '');
    },
  });
  const canStart = voice.status === 'idle' || voice.status === 'closed';

  const begin = async () => {
    if (preparing) return;
    const current = ++attempt.current;
    setProblem(null); setPreparing(true);
    try {
      const reply = await prepare();
      if (current !== attempt.current) return;
      if ('error' in reply) {
        setProblem(reply.error === 'limit' ? T('Limita de convorbiri de azi a fost atinsă. Încearcă mâine.', 'Лимит разговоров на сегодня исчерпан. Попробуй завтра.', "Today's limit of voice calls has been reached. Try again tomorrow.")
          : reply.error === 'closed' ? T('Acest link nu mai este activ.', 'Эта ссылка больше не работает.', 'This link is no longer active.')
            : T('Vocea EX AI nu este disponibilă acum. Încearcă mai târziu.', 'Голос EX AI сейчас недоступен. Попробуй позже.', 'The EX AI voice is not available right now. Try again later.'));
        return;
      }
      voice.start(`/api/live?ticket=${encodeURIComponent(reply.token)}&lang=${ui === 'ru' ? 'ru' : 'ro'}`);
    } catch {
      if (current === attempt.current) setProblem(T('Nu am putut porni vocea. Verifică internetul.', 'Не удалось запустить голос. Проверь интернет.', 'The voice could not start. Check your internet connection.'));
    } finally {
      if (current === attempt.current) setPreparing(false);
    }
  };
  // The visitor opened this view with a tap, so the call starts at once.
  useEffect(() => { if (!started.current) { started.current = true; void begin(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = () => { attempt.current++; voice.stop(); onClose(said.current.map(({ role, text }) => ({ role, text: text.trim() })).filter((turn) => turn.text)); };

  const errorText = problem ?? (voice.error
    ? /permission|notallowed|microphone|denied/i.test(voice.error)
      ? T('Permite accesul la microfon în setările browserului și încearcă din nou.', 'Разреши доступ к микрофону в настройках браузера и попробуй снова.', 'Allow microphone access in the browser settings and try again.')
      : T('Convorbirea s-a oprit. Poți porni una nouă.', 'Разговор прервался. Можно начать заново.', 'The call stopped. You can start a new one.')
    : null);
  const phase: NeuralPhase = voice.status === 'stopping' ? 'off' : preparing || voice.status === 'connecting' ? 'connecting' : voice.status === 'connected' ? 'live' : 'ended';
  const status = preparing ? T('Pregătesc vocea…', 'Готовлю голос…', 'Preparing the voice…')
    : voice.status === 'connecting' ? T('Se conectează…', 'Подключаюсь…', 'Connecting…')
      : voice.status === 'stopping' ? T('Se oprește…', 'Останавливаю…', 'Stopping…')
        : voice.status === 'connected' ? (voice.muted ? T('Microfonul este oprit', 'Микрофон выключен', 'Microphone is off') : T('Te ascult — vorbește', 'Слушаю — говори', 'Listening — speak'))
          : T('Convorbirea s-a oprit', 'Разговор завершён', 'The call has ended');

  return <div className="guest-translate" role="dialog" aria-modal="true" aria-label={T('Conversație vocală cu EX AI', 'Голосовой разговор с EX AI', 'Voice conversation with EX AI')}>
    <audio ref={voice.audioRef} controls className="exai-voice-audio" aria-label={T('Vocea EX AI', 'Голос EX AI', 'EX AI voice')} />
    <div className="exai-voice">
      <header className="exai-voice-top"><strong>EX AI</strong><span>{T('VOCE', 'ГОЛОС', 'VOICE')}</span></header>
      <div className="exai-voice-body">
        <div className="exai-voice-captions" aria-live="polite">
          <p className="exai-voice-status">{status}</p>
          {indicator}
          {turns.slice(-6).map((turn) => <p key={turn.id} className="exai-translate-line">{turn.role === 'user' ? <small>{turn.text}</small> : <span>{turn.text}</span>}</p>)}
          {!turns.length && <p className="exai-voice-none">{T('Aici apare ce vorbiți.', 'Здесь появится ваш разговор.', 'What you say appears here.')}</p>}
        </div>
        {errorText && <p role="alert" className="exai-voice-error">{errorText}</p>}
      </div>
      {voice.playbackBlocked && <button type="button" className="exai-voice-resume" onClick={voice.resumePlayback}><Play />{T('Redă vocea', 'Включить голос', 'Play the voice')}</button>}
      {canStart && !preparing && <button type="button" className="exai-voice-retry" onClick={() => void begin()}><RotateCcw />{T('Pornește din nou', 'Начать снова', 'Start again')}</button>}
      <div className="exai-voice-controls">
        <NeuralVoiceDock phase={phase} micMuted={voice.muted} streams={voice.streams} levels={levels}>
          <button type="button" className="neural-btn" data-kind="mic" aria-label={voice.muted ? T('Pornește microfonul', 'Включить микрофон', 'Turn the microphone on') : T('Oprește microfonul temporar', 'Временно выключить микрофон', 'Turn the microphone off for now')} aria-pressed={voice.muted} disabled={voice.status !== 'connected'} onClick={() => voice.setMuted(!voice.muted)}>
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="18" y="7" width="12" height="21" rx="6" /><path d="M12 22v2a12 12 0 0 0 24 0v-2M24 36v6M16.5 42h15" />{voice.muted && <path d="M9 8l30 32" />}</svg>
            <small>{T('Microfon', 'Микрофон', 'Microphone')}</small>
          </button>
          <button type="button" className="neural-btn" data-kind="stop" aria-label={T('Încheie convorbirea', 'Завершить разговор', 'End the call')} onClick={leave}><i /></button>
        </NeuralVoiceDock>
      </div>
    </div>
  </div>;
}

/**
 * EX AI on its own address for people without an account: written chat with internet search,
 * the spoken conversation and the translator. The conversation is kept only on this phone.
 */
export function GuestAi({ linkKey }: { linkKey: string }) {
  const check = useServerFn(guestTranslateOpen);
  const prepareVoice = useServerFn(prepareGuestTranslate);
  const [ui, setUi] = useState<GuestUi>('ro');
  const [messages, setMessages] = useState<Line[]>([]);
  const [restored, setRestored] = useState(false);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [status, setStatus] = useState<'ready' | 'submitted' | 'streaming'>('ready');
  const [searching, setSearching] = useState(false);
  const [next, setNext] = useState<string[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<Line[]>([]);
  log.current = messages;
  const T: Words = (ro, ru, en) => (ui === 'ru' ? ru : ui === 'en' ? en : ro);
  const busy = status !== 'ready';

  const link = useQuery({ queryKey: ['guest-translate-open', linkKey], queryFn: () => check({ data: { key: linkKey } }), staleTime: 60_000, retry: 1 });

  useEffect(() => {
    setUi(phoneUi());
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(CHAT_KEY) ?? '[]');
      const kept: Line[] = [];
      for (const item of Array.isArray(saved) ? saved : []) {
        if (!item || typeof item !== 'object') continue;
        const row = item as Record<string, unknown>;
        const role = row['role'], said = row['text'], id = row['id'];
        if ((role === 'user' || role === 'assistant') && typeof said === 'string' && typeof id === 'string') kept.push({ id, role, text: said });
      }
      setMessages(kept.slice(-KEEP));
    } catch { /* A damaged saved chat simply starts empty. */ }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored || busy) return;
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-KEEP))); } catch { /* The chat still works for this visit. */ }
  }, [messages, restored, busy]);
  useEffect(() => () => abort.current?.abort(), []);

  const send = useCallback(async (preset?: string) => {
    const body = (preset ?? text).trim().slice(0, GUEST_TEXT_MAX);
    if (!body || abort.current) return;
    const history = log.current.slice(-GUEST_HISTORY_MAX).map(({ role, text: said }) => ({ role, text: said.slice(0, GUEST_TEXT_MAX) }));
    const answer = crypto.randomUUID();
    setMessages((old) => [...old, { id: crypto.randomUUID(), role: 'user', text: body }]);
    setText(''); setNext([]); setStatus('submitted');
    const control = new AbortController();
    abort.current = control;
    const patch = (change: (old: string) => string) => setMessages((old) => (old.some((m) => m.id === answer)
      ? old.map((m) => (m.id === answer ? { ...m, text: change(m.text) } : m))
      : [...old, { id: answer, role: 'assistant', text: change('') }]));
    const failed = (code: AiErrorCode) => patch((old) => old || T(...GUEST_ERRORS[code]));
    try {
      const response = await fetch('/api/ai-guest-chat', { method: 'POST', signal: control.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: linkKey, text: body, history, lang: ui }) });
      if (response.status === 403) { void link.refetch(); failed('failed'); return; }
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
          if (event.t === 'delta') { setStatus('streaming'); setSearching(false); patch((old) => old + event.text); }
          else if (event.t === 'searching') { setStatus('streaming'); setSearching(true); }
          else if (event.t === 'done') patch(() => event.body);
          else if (event.t === 'ideas') setNext(event.items.filter((item) => typeof item === 'string' && item.trim()).slice(0, 3));
          else if (event.t === 'error') failed(event.code);
        }
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) failed('failed');
    } finally {
      if (abort.current === control) { abort.current = null; setStatus('ready'); setSearching(false); }
    }
  }, [text, ui, linkKey, link]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = () => { abort.current?.abort(); abort.current = null; setStatus('ready'); setSearching(false); setMessages([]); setNext([]); setText(''); };
  const voiceClosed = (turns: GuestTurn[]) => {
    setSpeaking(false);
    if (turns.length) setMessages((old) => [...old, ...turns.map((turn) => ({ ...turn, id: crypto.randomUUID() }))].slice(-KEEP));
  };

  if (link.isPending) return <div className="exai"><p className="exai-note" role="status">{T('Se deschide…', 'Открываю…', 'Opening…')}</p></div>;
  if (link.isError) return <div className="exai guest-ai-closed"><p className="exai-note" role="alert">{T('Nu am putut deschide pagina. Verifică internetul.', 'Не удалось открыть страницу. Проверь интернет.', 'The page could not open. Check your internet connection.')}</p><button type="button" className="exai-new" onClick={() => void link.refetch()}>{T('Încearcă iar', 'Ещё раз', 'Try again')}</button></div>;
  if (!link.data.open) return <div className="exai guest-ai-closed"><p className="exai-note" role="alert">{T('Acest link nu mai este activ. Cere unul nou.', 'Эта ссылка больше не работает. Попроси новую.', 'This link is no longer active. Ask for a new one.')}</p></div>;

  const empty = !messages.length && !busy;
  const open = focused || text.length > 0 || busy;
  const voiceLabel = T('Vorbește cu vocea', 'Говорить голосом', 'Talk by voice');
  const translateLabel = T('Traducător', 'Переводчик', 'Translator');

  return <div className="exai" lang={ui}>
    <header className="exai-top">
      <button type="button" className="exai-round" aria-label={T('Chat nou', 'Новый чат', 'New chat')} onClick={fresh}><SquarePen /></button>
      <h1 className="exai-title">EX AI</h1>
      <div className="exai-top-actions">
        <Link to="/traducator/$key" params={{ key: linkKey }} className="exai-round" aria-label={translateLabel}><Languages /></Link>
        <button type="button" className="exai-round" aria-label={voiceLabel} onClick={() => setSpeaking(true)}><AudioLines /></button>
      </div>
    </header>

    {empty ? <div className="exai-empty">
      <img src={face.url} alt="EX AI" width={720} height={252} className="exai-face" />
      <h1>{T('Salut! 👋', 'Привет! 👋', 'Hi! 👋')}</h1>
      <p>{T('Cu ce te pot ajuta?', 'Чем могу помочь?', 'How can I help?')}</p>
      <div className="guest-ai-start">
        <button type="button" onClick={() => setSpeaking(true)}><AudioLines />{voiceLabel}</button>
        <Link to="/traducator/$key" params={{ key: linkKey }}><Languages />{translateLabel}</Link>
      </div>
    </div> : <Conversation className="exai-log">
      <ConversationContent className="exai-log-content">
        {messages.map((message) => <Message key={message.id} from={message.role}>
          <MessageContent>{message.role === 'assistant' ? <MessageResponse>{aiShownBody(message.text)}</MessageResponse> : <span className="whitespace-pre-wrap break-words">{message.text}</span>}</MessageContent>
        </Message>)}
        {status === 'submitted' && <Message from="assistant"><Shimmer className="exai-thinking">{T('Mă gândesc…', 'Думаю…', 'Thinking…')}</Shimmer></Message>}
        {searching && <Message from="assistant"><Shimmer className="exai-thinking">{T('Caut pe internet…', 'Ищу в интернете…', 'Searching the internet…')}</Shimmer></Message>}
      </ConversationContent>
      <ConversationScrollButton className="exai-down" aria-label={T('Jos', 'Вниз', 'Down')} />
    </Conversation>}

    <div className="exai-composer" data-open={open} data-typing={focused}>
      {!busy && next.length > 0 && <div className="exai-next" role="group" aria-label={T('Idei pentru continuare', 'Идеи для продолжения', 'Ideas to continue')}>{next.map((idea) => <button key={idea} type="button" onClick={() => void send(idea)}>{idea}</button>)}</div>}
      <PromptInput className="exai-form" onSubmit={() => { void send(); }} onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
        <PromptInputTextarea className="exai-field" rows={1} value={text} maxLength={GUEST_TEXT_MAX} placeholder={T('Întreabă orice', 'Спросите что угодно', 'Ask anything')} aria-label={T('Mesaj pentru EX AI', 'Сообщение для EX AI', 'Message for EX AI')} onChange={(e) => setText(e.currentTarget.value)} />
        <PromptInputFooter className="exai-foot">
          <span />
          {busy ? <PromptInputSubmit className="exai-send" status={status} onStop={() => abort.current?.abort()} aria-label={T('Oprește', 'Остановить', 'Stop')} />
            : text.trim() && <PromptInputSubmit className="exai-send" aria-label={T('Trimite', 'Отправить', 'Send')}><ArrowUp /></PromptInputSubmit>}
        </PromptInputFooter>
      </PromptInput>
    </div>

    {speaking && <GuestVoice prepare={() => prepareVoice({ data: { key: linkKey } })} ui={ui} T={T} onClose={voiceClosed} />}
  </div>;
}
