import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Headphones, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useLiveVoice } from '@/hooks/use-live-voice';
import { guestTranslateOpen, prepareGuestTranslate } from '@/lib/guest-translate.functions';
import { TRANSLATE_LANGS, translateLines, translatePair, type TranslateFragment, type TranslateLang, type TranslatePair } from '@/lib/ex-ai-translate';
import { createNeuralLevels, NeuralVoiceDock, type NeuralPhase } from './NeuralVoiceDock';
import { TranslateLanguageArc } from './TranslateLanguageArc';
import { TranslateCodeHost, type TranslateRoom } from './TranslateCode';
import { createGuestTranslateRoom, joinTranslateRoom } from '@/lib/translate-room.functions';
import { normalizeRoomCode } from '@/lib/translate-room';

const PAIR_KEY = 'ex-guest-translate-pair';
const PREFS_KEY = 'ex-guest-translate-prefs';
type Ui = 'ro' | 'ru' | 'en';

const EN_NAMES: Record<TranslateLang, string> = { ro: 'Romanian', ru: 'Russian', en: 'English', uk: 'Ukrainian', nl: 'Dutch', de: 'German', fr: 'French', it: 'Italian', es: 'Spanish', pt: 'Portuguese', pl: 'Polish', tr: 'Turkish' };

function langLabel(code: TranslateLang, ui: Ui) {
  if (ui === 'en') return EN_NAMES[code];
  const lang = TRANSLATE_LANGS.find((item) => item.code === code);
  return lang ? lang[ui] : code;
}

/** The page speaks the visitor's phone language: Romanian, Russian, otherwise English. */
export function phoneUi(): Ui {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = tag.toLowerCase().slice(0, 2);
    if (code === 'ro' || code === 'ru') return code;
    if (code) return 'en';
  }
  return 'en';
}

/**
 * The translator on its own address, for people without an account. Each person opens it on
 * their own phone with their own headphones and hears the others in their language.
 */
/** A signed-in EX AI account runs the same translator on its own tickets instead of the link key. */
export type TranslateAccount = {
  prepare: () => Promise<{ token: string } | { error: 'closed' | 'credits' | 'limit' | 'failed' }>;
  createRoom: (pair: TranslatePair) => Promise<{ code: string; secret: string } | { error: 'closed' | 'limit' | 'failed' }>;
  onClose: () => void;
};
export function GuestTranslate({ linkKey, joinCode, account }: { linkKey: string | null; joinCode?: string; account?: TranslateAccount }) {
  const hosted = linkKey !== null || account !== undefined;
  const createRoom = useServerFn(createGuestTranslateRoom);
  const join = useServerFn(joinTranslateRoom);
  const [room, setRoom] = useState<TranslateRoom | null>(null);
  const [typed, setTyped] = useState(joinCode ?? '');
  const check = useServerFn(guestTranslateOpen);
  const prepare = useServerFn(prepareGuestTranslate);
  const levels = useRef(createNeuralLevels()).current;
  const [ui, setUi] = useState<Ui>('ro');
  const [pair, setPair] = useState<TranslatePair>({ mine: 'ro', theirs: 'en' });
  const [oneWay, setOneWay] = useState(true);
  const [speaking, setSpeaking] = useState(true);
  const [running, setRunning] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [fragments, setFragments] = useState<TranslateFragment[]>([]);
  const attempt = useRef(0);
  const T = (ro: string, ru: string, en: string) => (ui === 'ru' ? ru : ui === 'en' ? en : ro);

  const link = useQuery({ queryKey: ['guest-translate-open', linkKey], queryFn: () => (linkKey && !account ? check({ data: { key: linkKey } }) : { open: true }), staleTime: 60_000, retry: 1 });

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
    const language = phoneUi();
    setUi(language);
    let next = translatePair(language, null, language === 'ru');
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(PAIR_KEY) ?? 'null');
      if (typeof saved === 'object' && saved !== null) {
        const value = saved as Record<string, unknown>;
        next = translatePair(value['mine'], value['theirs'], language === 'ru');
      }
      const prefs: unknown = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
      if (typeof prefs === 'object' && prefs !== null) {
        const value = prefs as Record<string, unknown>;
        if (typeof value['oneWay'] === 'boolean') setOneWay(value['oneWay']);
      }
    } catch { /* Broken saved choices fall back to the phone language. */ }
    setPair(next);
  }, []);
  useEffect(() => { if (voice.audioRef.current) voice.audioRef.current.muted = !speaking; }, [speaking, voice.audioRef]);
  useEffect(() => {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ oneWay, speaking })); } catch { /* The switches still work for this visit. */ }
  }, [oneWay, speaking]);

  const lines = useMemo(() => translateLines(fragments), [fragments]);
  const canStart = voice.status === 'idle' || voice.status === 'closed';
  const pairLabel = `${langLabel(pair.mine, ui)} ⇄ ${langLabel(pair.theirs, ui)}`;

  const begin = async () => {
    if (preparing || !canStart) return;
    const current = ++attempt.current;
    setProblem(null); setSpeaking(true); setPreparing(true); setRunning(true); setFragments([]);
    try { localStorage.setItem(PAIR_KEY, JSON.stringify(pair)); } catch { /* The choice still works for this visit. */ }
    try {
      const joined = hosted ? null : await join({ data: { code: typed } });
      const reply = joined ?? await (account ? account.prepare() : prepare({ data: { key: linkKey ?? '' } }));
      if (current !== attempt.current) return;
      if ('error' in reply) {
        setRunning(false);
        setProblem(reply.error === 'code' ? T('Codul nu este bun sau a expirat. Cere unul nou.', 'Код неверный или истёк. Попроси новый.', 'The code is wrong or has expired. Ask for a new one.')
          : reply.error === 'tries' ? T('Prea multe încercări. Așteaptă zece minute.', 'Слишком много попыток. Подожди десять минут.', 'Too many tries. Wait ten minutes.')
          : reply.error === 'limit' ? T('Limita de traduceri de azi a fost atinsă. Încearcă mâine.', 'Лимит переводов на сегодня исчерпан. Попробуй завтра.', "Today's translation limit has been reached. Try again tomorrow.")
          : reply.error === 'closed' ? T('Acest link nu mai este activ.', 'Эта ссылка больше не работает.', 'This link is no longer active.')
            : T('Traducătorul nu este disponibil acum. Încearcă mai târziu.', 'Переводчик сейчас недоступен. Попробуй позже.', 'The translator is not available right now. Try again later.'));
        if (reply.error === 'closed') void link.refetch();
        return;
      }
      // Someone who entered with a code speaks the language the host chose for them.
      const used: TranslatePair = joined && 'mine' in joined ? { mine: joined.mine, theirs: joined.theirs } : pair;
      if (used !== pair) setPair(used);
      voice.start(`/api/live?ticket=${encodeURIComponent(reply.token)}&lang=${ui === 'ru' ? 'ru' : 'ro'}&mode=translate&mine=${used.mine}&theirs=${used.theirs}${oneWay || room || !hosted ? '&dir=in' : ''}`);
    } catch {
      if (current !== attempt.current) return;
      setRunning(false);
      setProblem(T('Nu am putut porni traducătorul. Verifică internetul.', 'Не удалось запустить переводчик. Проверь интернет.', 'The translator could not start. Check your internet connection.'));
    } finally {
      if (current === attempt.current) setPreparing(false);
    }
  };
  const stop = () => { attempt.current++; voice.stop(); setPreparing(false); setRunning(false); };

  const choose = (side: keyof TranslatePair, code: TranslateLang) => { setRoom(null); setPair((old) => {
    if (side === 'mine') return { mine: code, theirs: code === old.theirs ? old.mine : old.theirs };
    return { theirs: code, mine: code === old.mine ? old.theirs : old.mine };
  }); };

  const errorText = voice.error
    ? /permission|notallowed|microphone|denied/i.test(voice.error)
      ? T('Permite accesul la microfon în setările browserului și încearcă din nou.', 'Разреши доступ к микрофону в настройках браузера и попробуй снова.', 'Allow microphone access in the browser settings and try again.')
      : T('Traducătorul s-a oprit. Poți porni unul nou.', 'Переводчик прервался. Можно начать заново.', 'The translator stopped. You can start a new one.')
    : null;
  const phase: NeuralPhase = voice.status === 'stopping' ? 'off' : preparing || voice.status === 'connecting' ? 'connecting' : voice.status === 'connected' ? 'live' : 'ended';
  const status = preparing ? T('Pregătesc traducătorul…', 'Готовлю переводчик…', 'Preparing the translator…')
    : voice.status === 'connecting' ? T('Se conectează…', 'Подключаюсь…', 'Connecting…')
      : voice.status === 'stopping' ? T('Se oprește…', 'Останавливаю…', 'Stopping…')
        : voice.status === 'closed' ? T('Traducerea s-a oprit', 'Перевод завершён', 'Translation stopped')
          : voice.muted ? T('Microfonul este oprit', 'Микрофон выключен', 'Microphone is off')
            : `${T('Ascult', 'Слушаю', 'Listening')}: ${pairLabel}`;

  const top = <header className="exai-voice-top">{account && !running && <button type="button" className="translate-back" onClick={account.onClose}>{T('Înapoi', 'Назад', 'Back')}</button>}<strong>EX AI</strong><span>{T('TRADUCĂTOR', 'ПЕРЕВОДЧИК', 'TRANSLATOR')}</span></header>;
  const voiceSwitch = <button type="button" className="exai-voice-switch" aria-pressed={speaking} onClick={() => setSpeaking((value) => !value)}>
    {speaking ? <Volume2 /> : <VolumeX />}{T('Traducere cu voce', 'Перевод голосом', 'Spoken translation')}
  </button>;

  return <main className="guest-translate">
    <audio ref={voice.audioRef} controls className="exai-voice-audio" aria-label={T('Vocea traducătorului', 'Голос переводчика', 'Translator voice')} />
    {link.isPending ? <div className="exai-voice">{top}<p className="guest-translate-note" role="status">{T('Se deschide…', 'Открываю…', 'Opening…')}</p></div>
      : link.isError ? <div className="exai-voice">{top}<p className="guest-translate-note" role="alert">{T('Nu am putut deschide pagina. Verifică internetul.', 'Не удалось открыть страницу. Проверь интернет.', 'The page could not open. Check your internet connection.')}</p><button type="button" className="exai-voice-retry" onClick={() => void link.refetch()}>{T('Încearcă iar', 'Ещё раз', 'Try again')}</button></div>
        : !link.data.open ? <div className="exai-voice">{top}<p className="guest-translate-note" role="alert">{T('Acest link nu mai este activ. Cere unul nou.', 'Эта ссылка больше не работает. Попроси новую.', 'This link is no longer active. Ask for a new one.')}</p></div>
          : !running && !hosted ? <div className="exai-voice">
            {top}
            <form className="exai-translate-pick" onSubmit={(event) => { event.preventDefault(); void begin(); }}>
              <div className="translate-join">
                <div className="translate-water" aria-hidden="true"><i /><i /><i /><span /></div>
                <label htmlFor="translate-join-code">{T('Scrie codul primit', 'Введи полученный код', 'Type the code you were given')}</label>
                <input id="translate-join-code" inputMode="numeric" autoComplete="off" maxLength={9} placeholder="000 000" value={typed} onChange={(event) => { setTyped(event.target.value.replace(/[^0-9 -]/g, '')); setProblem(null); }} />
                <ol className="translate-steps">
                  <li>{T('Cere codul de 6 cifre de la persoana cu care vorbești.', 'Попроси у собеседника код из 6 цифр.', 'Ask the person you are talking with for the 6-digit code.')}</li>
                  <li>{T('Scrie-l mai sus și apasă Intră, apoi permite microfonul.', 'Введи его выше и нажми «Войти», затем разреши микрофон.', 'Type it above and press Join, then allow the microphone.')}</li>
                  <li>{T('Pune căștile: auzi în limba ta ce spune cealaltă persoană.', 'Надень наушники: ты слышишь на своём языке, что говорит собеседник.', 'Put your headphones on: you hear what the other person says in your language.')}</li>
                </ol>
                {problem && <p role="alert" className="exai-voice-error">{problem}</p>}
                <button type="submit" className="exai-voice-retry translate-start" disabled={preparing || !normalizeRoomCode(typed)}>{T('Intră', 'Войти', 'Join')}</button>
              </div>
            </form>
          </div>
          : !running ? <div className="exai-voice">
            {top}
            <div className="exai-translate-pick">
              <TranslateLanguageArc value={pair.mine} onChange={(code) => choose('mine', code)} label={T('Limba mea', 'Мой язык', 'My language')} labelFor={(code) => langLabel(code, ui)} hint={T('Glisează pe arc sau apasă pentru altă limbă', 'Листай дугу или нажми, чтобы сменить язык', 'Swipe the arc or tap to change language')} />
              <div className="translate-water" aria-hidden="true"><i /><i /><i /><span /></div>
              <TranslateLanguageArc lower value={pair.theirs} onChange={(code) => choose('theirs', code)} label={T('Limba lor', 'Язык собеседника', 'Their language')} labelFor={(code) => langLabel(code, ui)} hint={T('Glisează pe arc sau apasă pentru altă limbă', 'Листай дугу или нажми, чтобы сменить язык', 'Swipe the arc or tap to change language')} />
              <button type="button" className="exai-voice-switch" aria-pressed={oneWay} onClick={() => setOneWay((value) => !value)}>
                <Headphones />{T('Căști: aud doar în limba mea', 'Наушники: слышу только на своём языке', 'Headphones: I only hear my language')}
              </button>
              <p className="exai-translate-hint">{oneWay
                ? T('Pune căștile. Auzi în limba ta ce spun ceilalți; când vorbești tu, el tace.', 'Надень наушники. Ты слышишь на своём языке, что говорят другие; когда говоришь ты, он молчит.', 'Put your headphones on. You hear what the others say in your language; it stays silent while you speak.')
                : T('Vorbiți pe rând: el traduce ce spun ei în limba ta, iar ce spui tu în limba lor.', 'Говорите по очереди: он переводит их слова на твой язык, а твои — на их язык.', 'Take turns: it translates what they say into your language and what you say into theirs.')}</p>
              <TranslateCodeHost ui={ui} room={room} onRoom={setRoom} create={() => (account ? account.createRoom(pair) : createRoom({ data: { key: linkKey ?? '', pair } }))} />
              <Link to="/traducator/$key" params={{ key: 'cod' }} className="exai-translate-hint">{T('Am primit un cod', 'У меня есть код', 'I have a code')}</Link>
              {problem && <p role="alert" className="exai-voice-error">{problem}</p>}
              <button type="button" className="exai-voice-retry translate-start" disabled={preparing} onClick={() => void begin()}>{T('Începe', 'Начать', 'Start')}</button>
            </div>
          </div>
            : <div className="exai-voice">
              {top}
              <div className="exai-voice-body">
                <div className="exai-voice-captions" aria-live="polite">
                  <p className="exai-voice-status">{status}</p>
                  {lines.map((line) => <p key={line.id} className="exai-translate-line">{line.original && <small>{line.original}</small>}<span>{line.text}</span></p>)}
                  {!lines.length && <p className="exai-voice-none">{T('Aici apare traducerea.', 'Здесь появится перевод.', 'The translation appears here.')}</p>}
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
                  <button type="button" className="neural-btn" data-kind="stop" aria-label={T('Încheie traducerea', 'Завершить перевод', 'End the translation')} onClick={stop}><i /></button>
                </NeuralVoiceDock>
              </div>
            </div>}
  </main>;
}
