import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUp, AudioLines, Languages, LogOut, Menu, SquarePen, Trash2, UserX, X } from 'lucide-react';
import { Conversation, ConversationContent, ConversationScrollButton } from '@/components/ai-elements/conversation';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from '@/components/ai-elements/prompt-input';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { aiShownBody, readEvents, type AiErrorCode } from '@/lib/ex-ai';
import { createExaiTranslateRoom, exaiAppStart, exaiChat, exaiChats, exaiDeleteAccount, exaiDeleteChat, exaiMe, exaiSaveVoice, exaiSignOut, prepareExaiVoice } from '@/lib/exai-account.functions';
import { ACCOUNT_TEXT_MAX, ACCOUNT_VOICE_TURNS, APP_AGENT, GOOGLE_PATH, type AccountLine, type AccountUi } from '@/lib/exai-account';
import type { GuestTurn } from '@/lib/guest-translate';
import face from '@/assets/ex-ai-logo.webp.asset.json';
import { GUEST_ERRORS, GuestVoice, type Words } from './GuestAi';
import { GuestTranslate, phoneUi } from './GuestTranslate';

const PROBLEMS: Record<string, [string, string, string]> = {
  blocked: ['Acest cont nu poate folosi EX AI.', 'Этот аккаунт не может пользоваться EX AI.', 'This account cannot use EX AI.'],
  code: ['Conectarea a expirat. Încearcă din nou.', 'Вход истёк. Попробуй ещё раз.', 'The sign-in expired. Try again.'],
  google: ['Conectarea cu Google nu a reușit. Încearcă din nou.', 'Не удалось войти через Google. Попробуй ещё раз.', 'Google sign-in did not work. Try again.'],
};

/** Google's own mark, unchanged, as its branding rules require. */
function GoogleMark() {
  return <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" /><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" /><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" /><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" /></svg>;
}

/**
 * EX AI for people who sign in with Google: its own accounts, apart from the game. Written chat
 * with internet search, saved conversations, the spoken conversation and the translator.
 */
export function AccountAi({ problem }: { problem?: string }) {
  const me = useServerFn(exaiMe), listChats = useServerFn(exaiChats), openChat = useServerFn(exaiChat), removeChat = useServerFn(exaiDeleteChat);
  const signOut = useServerFn(exaiSignOut), removeAccount = useServerFn(exaiDeleteAccount), saveVoice = useServerFn(exaiSaveVoice);
  const prepareVoice = useServerFn(prepareExaiVoice), createRoom = useServerFn(createExaiTranslateRoom), appStart = useServerFn(exaiAppStart);
  const client = useQueryClient();
  const [ui, setUi] = useState<AccountUi>('ro');
  const [inApp, setInApp] = useState(false);
  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AccountLine[]>([]);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [status, setStatus] = useState<'ready' | 'submitted' | 'streaming'>('ready');
  const [searching, setSearching] = useState(false);
  const [next, setNext] = useState<string[]>([]);
  const [side, setSide] = useState(false);
  const [view, setView] = useState<'chat' | 'voice' | 'translate'>('chat');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const current = useRef<string | null>(null);
  current.current = chatId;
  const T: Words = (ro, ru, en) => (ui === 'ru' ? ru : ui === 'en' ? en : ro);
  const busy = status !== 'ready';

  useEffect(() => { setUi(phoneUi()); setInApp(navigator.userAgent.includes(APP_AGENT)); }, []);
  useEffect(() => () => abort.current?.abort(), []);

  const who = useQuery({ queryKey: ['exai-me'], queryFn: () => me(), staleTime: 60_000, retry: 1 });
  const account = who.data?.account ?? null;
  // Inside the app, the sign-in is tied to this phone before the button can be pressed.
  const proof = useQuery({ queryKey: ['exai-app-proof'], queryFn: () => appStart(), enabled: inApp && who.isSuccess && !account, staleTime: 5 * 60_000, refetchInterval: 5 * 60_000, retry: 2 });
  const chats = useQuery({ queryKey: ['exai-chats'], queryFn: () => listChats(), enabled: !!account, staleTime: 30_000 });

  const fresh = () => { abort.current?.abort(); abort.current = null; setStatus('ready'); setSearching(false); setChatId(null); setMessages([]); setNext([]); setText(''); setNotice(null); setSide(false); };

  const pick = async (id: string) => {
    abort.current?.abort(); abort.current = null; setStatus('ready'); setSearching(false);
    setSide(false); setNext([]); setNotice(null); setLoading(true); setChatId(id); setMessages([]);
    try {
      const reply = await openChat({ data: { id } });
      if (current.current !== id) return;
      if ('error' in reply) { setChatId(null); setNotice(T('Conversația nu mai există.', 'Этот чат больше не существует.', 'This conversation no longer exists.')); void chats.refetch(); }
      else setMessages(reply.lines);
    } catch {
      if (current.current === id) { setChatId(null); setNotice(T('Nu am putut deschide conversația. Verifică internetul.', 'Не удалось открыть чат. Проверь интернет.', 'The conversation could not open. Check your internet connection.')); }
    } finally { setLoading(false); }
  };

  const drop = async (id: string) => {
    try {
      const reply = await removeChat({ data: { id } });
      if (!reply.ok) throw new Error('failed');
      if (current.current === id) fresh();
      await client.invalidateQueries({ queryKey: ['exai-chats'] });
    } catch { setNotice(T('Conversația nu a putut fi ștearsă.', 'Не удалось удалить чат.', 'The conversation could not be deleted.')); }
  };

  const leave = async (remove: boolean) => {
    try {
      const reply = remove ? await removeAccount() : await signOut();
      if (!reply.ok) throw new Error('failed');
      fresh(); setConfirmDelete(false);
      client.removeQueries({ queryKey: ['exai-chats'] });
      await client.invalidateQueries({ queryKey: ['exai-me'] });
    } catch { setNotice(T('Nu a reușit. Verifică internetul și încearcă din nou.', 'Не получилось. Проверь интернет и попробуй снова.', 'That did not work. Check your internet connection and try again.')); }
  };

  const send = useCallback(async (preset?: string) => {
    const body = (preset ?? text).trim().slice(0, ACCOUNT_TEXT_MAX);
    if (!body || abort.current) return;
    const answer = crypto.randomUUID();
    setMessages((old) => [...old, { id: crypto.randomUUID(), role: 'user', text: body }]);
    setText(''); setNext([]); setNotice(null); setStatus('submitted');
    const control = new AbortController();
    abort.current = control;
    const patch = (change: (old: string) => string) => setMessages((old) => (old.some((m) => m.id === answer)
      ? old.map((m) => (m.id === answer ? { ...m, text: change(m.text) } : m))
      : [...old, { id: answer, role: 'assistant', text: change('') }]));
    const failed = (code: AiErrorCode) => patch((old) => old || T(...GUEST_ERRORS[code]));
    try {
      const response = await fetch('/api/ex-ai-account-chat', { method: 'POST', signal: control.signal, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chatId: current.current, text: body, lang: ui }) });
      if (response.status === 401) { void who.refetch(); failed('failed'); return; }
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
          else if (event.t === 'delta') { setStatus('streaming'); setSearching(false); patch((old) => old + event.text); }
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
      void client.invalidateQueries({ queryKey: ['exai-chats'] });
    }
  }, [text, ui, who, client]); // eslint-disable-line react-hooks/exhaustive-deps

  const voiceClosed = (turns: GuestTurn[]) => {
    setView('chat');
    if (!turns.length) return;
    const kept = turns.slice(-ACCOUNT_VOICE_TURNS).map((turn) => ({ role: turn.role, text: turn.text.slice(0, ACCOUNT_TEXT_MAX * 2) }));
    setMessages((old) => [...old, ...kept.map((turn) => ({ ...turn, id: crypto.randomUUID() }))]);
    const into = current.current;
    void saveVoice({ data: { chatId: into, turns: kept } }).then((reply) => {
      if ('error' in reply) { setNotice(T('Convorbirea nu a putut fi salvată.', 'Разговор не удалось сохранить.', 'The call could not be saved.')); return; }
      if (current.current === into) { current.current = reply.chatId; setChatId(reply.chatId); }
      void client.invalidateQueries({ queryKey: ['exai-chats'] });
    }).catch(() => setNotice(T('Convorbirea nu a putut fi salvată.', 'Разговор не удалось сохранить.', 'The call could not be saved.')));
  };

  if (who.isPending) return <div className="exai"><p className="exai-note" role="status">{T('Se deschide…', 'Открываю…', 'Opening…')}</p></div>;
  if (who.isError) return <div className="exai guest-ai-closed"><p className="exai-note" role="alert">{T('Nu am putut deschide pagina. Verifică internetul.', 'Не удалось открыть страницу. Проверь интернет.', 'The page could not open. Check your internet connection.')}</p><button type="button" className="exai-new" onClick={() => void who.refetch()}>{T('Încearcă iar', 'Ещё раз', 'Try again')}</button></div>;

  if (!account) {
    const reason = problem ? PROBLEMS[problem] : undefined;
    return <main className="exai exai-signin" lang={ui}>
      <img src={face.url} alt="EX AI" width={720} height={252} className="exai-face" />
      <h1>EX AI</h1>
      <p>{T('Conectează-te ca să vorbești cu EX AI și să-ți păstrezi conversațiile.', 'Войди, чтобы говорить с EX AI и сохранять свои чаты.', 'Sign in to talk with EX AI and keep your conversations.')}</p>
      {reason && <p role="alert" className="exai-signin-error">{T(...reason)}</p>}
      {/* A plain address: in the EX AI app it opens in the phone browser, where Google allows sign-in. */}
      {inApp && !proof.data
        ? proof.isError ? <button type="button" className="exai-new" onClick={() => void proof.refetch()}>{T('Încearcă iar', 'Ещё раз', 'Try again')}</button> : <p className="exai-note" role="status">{T('Se pregătește conectarea…', 'Готовлю вход…', 'Preparing sign-in…')}</p>
        : <a className="exai-google" href={`${GOOGLE_PATH}?start=1${inApp && proof.data ? `&app=${proof.data.proof}` : ''}`}><GoogleMark />{T('Continuă cu Google', 'Продолжить с Google', 'Continue with Google')}</a>}
      <small>{T('Este un cont doar pentru EX AI, separat de contul de joc.', 'Это аккаунт только для EX AI, отдельный от игрового.', 'This account is for EX AI only, separate from the game account.')}</small>
    </main>;
  }

  if (view === 'translate') return <GuestTranslate linkKey={null} account={{ prepare: () => prepareVoice(), createRoom: (pair) => createRoom({ data: pair }), onClose: () => setView('chat') }} />;

  const empty = !messages.length && !busy && !loading;
  const open = focused || text.length > 0 || busy;
  const voiceLabel = T('Vorbește cu vocea', 'Говорить голосом', 'Talk by voice');
  const translateLabel = T('Traducător', 'Переводчик', 'Translator');
  const first = account.name?.split(' ')[0];

  return <div className="exai" lang={ui}>
    <header className="exai-top">
      <button type="button" className="exai-round" aria-label={T('Conversații și cont', 'Чаты и аккаунт', 'Conversations and account')} onClick={() => setSide(true)}><Menu /></button>
      <h1 className="exai-title">EX AI</h1>
      <div className="exai-top-actions">
        <button type="button" className="exai-round" aria-label={translateLabel} onClick={() => setView('translate')}><Languages /></button>
        <button type="button" className="exai-round" aria-label={voiceLabel} onClick={() => setView('voice')}><AudioLines /></button>
      </div>
    </header>

    {notice && <p role="alert" className="exai-note">{notice}</p>}
    {loading ? <p className="exai-note" role="status">{T('Se deschide…', 'Открываю…', 'Opening…')}</p> : empty ? <div className="exai-empty">
      <img src={face.url} alt="EX AI" width={720} height={252} className="exai-face" />
      <h1>{first ? T(`Salut, ${first}! 👋`, `Привет, ${first}! 👋`, `Hi, ${first}! 👋`) : T('Salut! 👋', 'Привет! 👋', 'Hi! 👋')}</h1>
      <p>{T('Cu ce te pot ajuta?', 'Чем могу помочь?', 'How can I help?')}</p>
      <div className="guest-ai-start">
        <button type="button" onClick={() => setView('voice')}><AudioLines />{voiceLabel}</button>
        <button type="button" onClick={() => setView('translate')}><Languages />{translateLabel}</button>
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
        <PromptInputTextarea className="exai-field" rows={1} value={text} maxLength={ACCOUNT_TEXT_MAX} placeholder={T('Întreabă orice', 'Спросите что угодно', 'Ask anything')} aria-label={T('Mesaj pentru EX AI', 'Сообщение для EX AI', 'Message for EX AI')} onChange={(e) => setText(e.currentTarget.value)} />
        <PromptInputFooter className="exai-foot">
          <span />
          {busy ? <PromptInputSubmit className="exai-send" status={status} onStop={() => abort.current?.abort()} aria-label={T('Oprește', 'Остановить', 'Stop')} />
            : text.trim() && <PromptInputSubmit className="exai-send" aria-label={T('Trimite', 'Отправить', 'Send')}><ArrowUp /></PromptInputSubmit>}
        </PromptInputFooter>
      </PromptInput>
    </div>

    {side && <aside className="exai-side" role="dialog" aria-modal="true" aria-label={T('Conversații și cont', 'Чаты и аккаунт', 'Conversations and account')}>
      <button type="button" className="exai-round exai-side-close" aria-label={T('Închide', 'Закрыть', 'Close')} onClick={() => { setSide(false); setConfirmDelete(false); }}><X /></button>
      <div className="exai-side-scroll">
        <nav className="exai-side-nav"><button type="button" onClick={fresh}><SquarePen />{T('Chat nou', 'Новый чат', 'New chat')}</button></nav>
        <h2 className="exai-acc-head">{T('Conversații', 'Чаты', 'Conversations')}</h2>
        {chats.isPending ? <p className="exai-note" role="status">{T('Se încarcă…', 'Загружаю…', 'Loading…')}</p>
          : chats.isError ? <p className="exai-note" role="alert">{T('Conversațiile nu au putut fi citite.', 'Не удалось загрузить чаты.', 'The conversations could not be loaded.')}</p>
            : !chats.data.chats.length ? <p className="exai-note">{T('Încă nu ai conversații salvate.', 'Сохранённых чатов пока нет.', 'No saved conversations yet.')}</p>
              : chats.data.chats.map((chat) => <div key={chat.id} className="exai-thread" data-active={chat.id === chatId}>
                <button type="button" className="exai-thread-open" onClick={() => void pick(chat.id)}>{chat.title}</button>
                <button type="button" className="exai-thread-more" aria-label={`${T('Șterge conversația', 'Удалить чат', 'Delete conversation')}: ${chat.title}`} onClick={() => void drop(chat.id)}><Trash2 /></button>
              </div>)}
        <h2 className="exai-acc-head">{T('Cont', 'Аккаунт', 'Account')}</h2>
        <p className="exai-acc-mail">{account.name ? `${account.name} · ` : ''}{account.email}</p>
        <nav className="exai-side-nav exai-acc-nav">
          <button type="button" onClick={() => void leave(false)}><LogOut />{T('Ieși din cont', 'Выйти', 'Sign out')}</button>
          {confirmDelete
            ? <button type="button" data-danger="true" onClick={() => void leave(true)}><UserX />{T('Da, șterge contul și conversațiile', 'Да, удалить аккаунт и чаты', 'Yes, delete the account and chats')}</button>
            : <button type="button" data-danger="true" onClick={() => setConfirmDelete(true)}><UserX />{T('Șterge contul EX AI', 'Удалить аккаунт EX AI', 'Delete the EX AI account')}</button>}
        </nav>
      </div>
    </aside>}

    {view === 'voice' && <GuestVoice prepare={() => prepareVoice()} ui={ui} T={T} onClose={voiceClosed} />}
  </div>;
}
