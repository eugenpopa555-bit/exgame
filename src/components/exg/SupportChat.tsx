import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, Check, Copy, Headset, KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { getSavedUid, signInWithId } from '@/lib/device-account';
import { prepareImage } from '@/lib/storage';
import { SUPPORT_STORE, supportEventText, type SupportMessage } from '@/lib/support';
import { completeSupportRecovery, openSupportTicket, readSupportTicket, requestSupportHuman, sendSupportImage, sendSupportMessage } from '@/lib/support.functions';
import { ChatComposer } from './ChatComposer';
import { ReadFailure } from './ReadFailure';
import { field } from './ui';
import { askRecoveryCode, readConfirmedAccount, saveConfirmedAccount, type ScanAccount } from '@/lib/account-scan';
import { AccountScanner, ConfirmedAccount } from './AccountScanner';

type Saved = { ticketId: string; secret: string; uid: string };

const TXT = {
  ro: {
    title: 'Suport', ai: 'Asistent AI', waiting: 'Se caută un om…', human: 'Suport real conectat', closed: 'Conversație închisă',
    intro: 'Scrie ID-ul tău Free Fire, îți găsim contul și vorbești cu asistentul nostru. Dacă nu te descurci, poți cere un om din echipă.',
    start: 'Începe conversația', limit: 'Prea multe încercări. Mai încearcă puțin mai târziu.', askHuman: 'Cere suport uman',
    youLabel: 'Tu', aiLabel: 'Asistent AI', adminLabel: 'Suport real', typing: 'Asistentul scrie…',
    code: 'Codul tău de recuperare', copy: 'Copiază', copied: 'Copiat', valid: 'Valabil încă', expired: 'Codurile din suport sunt dezactivate. Folosește Telegram-ul legat anterior.',
    enter: 'Introdu codul', pw: 'Parola nouă (min. 6 caractere)', pw2: 'Confirmă parola nouă', recover: 'Recuperează contul',
    badCode: 'Cod greșit.', weak: 'Parola nu a fost acceptată. Alege una mai lungă și mai greu de ghicit.', mismatch: 'Parolele nu sunt la fel.', done: 'Parola a fost schimbată!',
    photoBad: 'Poza nu a putut fi trimisă.', photoLimit: 'Ai trimis deja numărul maxim de poze.', error: 'Nu s-a putut trimite. Încearcă din nou.',
    again: 'Începe o conversație nouă', back: 'Înapoi la intrare', photo: 'Captură de ecran',
  },
  ru: {
    title: 'Поддержка', ai: 'ИИ-ассистент', waiting: 'Ищем оператора…', human: 'Оператор на связи', closed: 'Чат закрыт',
    intro: 'Введите свой ID Free Fire — найдём аккаунт, и можно писать ассистенту. Если не получится — позовите человека из команды.',
    start: 'Начать чат', limit: 'Слишком много попыток. Попробуйте позже.', askHuman: 'Позвать оператора',
    youLabel: 'Вы', aiLabel: 'ИИ-ассистент', adminLabel: 'Оператор', typing: 'Ассистент печатает…',
    code: 'Ваш код восстановления', copy: 'Скопировать', copied: 'Скопировано', valid: 'Действует ещё', expired: 'Коды в поддержке отключены. Используй ранее привязанный Telegram.',
    enter: 'Введите код', pw: 'Новый пароль (мин. 6 символов)', pw2: 'Подтвердите новый пароль', recover: 'Восстановить аккаунт',
    badCode: 'Неверный код.', weak: 'Пароль не принят. Выберите длиннее и сложнее.', mismatch: 'Пароли не совпадают.', done: 'Пароль изменён!',
    photoBad: 'Не удалось отправить фото.', photoLimit: 'Вы уже отправили максимум фото.', error: 'Не удалось отправить. Повторите.',
    again: 'Начать новый чат', back: 'Назад ко входу', photo: 'Скриншот',
  },
};

function toDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(blob);
  });
}

export function SupportChat() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = TXT[ru ? 'ru' : 'ro'];
  const open = useServerFn(openSupportTicket);
  const read = useServerFn(readSupportTicket);
  const send = useServerFn(sendSupportMessage);
  const sendImage = useServerFn(sendSupportImage);
  const askHuman = useServerFn(requestSupportHuman);
  const recover = useServerFn(completeSupportRecovery);
  const client = useQueryClient();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [uid, setUid] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<ScanAccount | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<{ value: string; at: number } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const images = useRef(new Map<string, string>());
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SUPPORT_STORE);
      if (raw) setSaved(JSON.parse(raw) as Saved);
      else {
        const confirmed = readConfirmedAccount();
        if (confirmed) { setAccount(confirmed); setUid(confirmed.uid); }
        else setUid(getSavedUid() ?? '');
      }
    } catch { /* start fresh */ }
    setLoaded(true);
  }, []);

  const key = ['support', saved?.ticketId];
  const q = useQuery({
    queryKey: key,
    enabled: !!saved,
    refetchInterval: 3000,
    queryFn: () => read({ data: { ticketId: saved!.ticketId, secret: saved!.secret } }),
  });
  const status = q.data?.status;
  const messages = q.data?.messages ?? [];
  const liveCode = q.data?.code ?? null;

  // The server says how long the code still lives, so a wrong phone clock cannot extend it.
  useEffect(() => {
    if (!liveCode) { setDeadline(null); return; }
    setDeadline({ value: liveCode.value, at: Date.now() + liveCode.secondsLeft * 1000 });
  }, [liveCode?.value, liveCode?.secondsLeft]);
  useEffect(() => {
    if (!deadline) { setSeconds(0); return; }
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline.at - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [deadline]);
  useEffect(() => { setCopied(false); }, [deadline?.value]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length, busy, seconds > 0]);

  const reset = () => { localStorage.removeItem(SUPPORT_STORE); setSaved(null); setAccount(readConfirmedAccount()); setUid(readConfirmedAccount()?.uid ?? getSavedUid() ?? ''); setCode(''); setPw(''); setPw2(''); };
  const refresh = () => client.invalidateQueries({ queryKey: key });

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!account) { if (uid.length >= 5) setScanning(true); return; }
    setBusy(true);
    try {
      const result = await open({ data: { uid, lang: ru ? 'ru' : 'ro' } });
      if (!result.ok) { toast.error(L.limit); return; }
      const next: Saved = { ticketId: result.ticketId, secret: result.secret, uid };
      localStorage.setItem(SUPPORT_STORE, JSON.stringify(next));
      setSaved(next);
    } catch { toast.error(L.error); } finally { setBusy(false); }
  };

  const submit = async () => {
    const body = text.trim();
    if (!saved || !body || busy) return;
    setBusy(true);
    setText('');
    try {
      const result = await send({ data: { ticketId: saved.ticketId, secret: saved.secret, body } });
      if (!result.ok) { setText(body); toast.error(result.error === 'limit' ? L.limit : L.closed); }
    } catch { setText(body); toast.error(L.error); } finally { setBusy(false); await refresh(); }
  };

  const photo = async (file: File | undefined) => {
    if (!saved || !file) return;
    setProgress(10);
    try {
      const blob = await prepareImage(file, 0.5, 1280);
      if (!blob || blob.type !== 'image/jpeg') { toast.error(L.photoBad); return; }
      setProgress(50);
      const result = await sendImage({ data: { ticketId: saved.ticketId, secret: saved.secret, image: await toDataUrl(blob) } });
      if (!result.ok) toast.error(result.error === 'limit' ? L.photoLimit : L.photoBad);
      setProgress(100);
    } catch { toast.error(L.photoBad); } finally { setProgress(null); await refresh(); }
  };

  const human = async () => {
    if (!saved) return;
    setBusy(true);
    try { await askHuman({ data: { ticketId: saved.ticketId, secret: saved.secret } }); }
    catch { toast.error(L.error); } finally { setBusy(false); await refresh(); }
  };

  const copy = async () => {
    if (!deadline) return;
    try { await navigator.clipboard.writeText(deadline.value); setCopied(true); toast.success(L.copied); }
    catch { toast.error(deadline.value); }
  };

  const finish = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!saved) return;
    if (pw.length < 6) { toast.error(L.weak); return; }
    if (pw !== pw2) { toast.error(L.mismatch); return; }
    setBusy(true);
    try {
      const result = await recover({ data: { ticketId: saved.ticketId, secret: saved.secret, code, password: pw } });
      if (!result.ok) { toast.error(lang === 'ru' ? 'Смена пароля через чат отключена. Используй ранее привязанный Telegram.' : 'Schimbarea parolei prin chat este oprită. Folosește Telegram-ul legat anterior.'); return; }
      localStorage.removeItem(SUPPORT_STORE);
      toast.success(L.done);
      const signedIn = await signInWithId(result.uid, pw);
      window.location.assign(signedIn ? '/' : '/auth');
    } catch { toast.error(L.error); } finally { setBusy(false); }
  };

  const header = (
    <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-3">
      <Button asChild size="icon" variant="outline" className="shrink-0 rounded-full">
        <Link to="/auth" search={{ next: undefined }} aria-label={L.back}><ArrowLeft /></Link>
      </Button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg">{L.title} EX GAMING</h1>
        {saved && status && status !== 'gone' && (
          <p className={`flex items-center gap-1.5 text-xs ${status === 'human' ? 'text-secondary' : 'text-muted-foreground'}`} role="status">
            {status === 'human' ? <ShieldCheck className="h-3.5 w-3.5" /> : status === 'ai' ? <Bot className="h-3.5 w-3.5" /> : <Headset className="h-3.5 w-3.5" />}
            {L[status]}
          </p>
        )}
      </div>
    </header>
  );

  if (!loaded) return <div className="chat-screen fixed inset-x-0 mx-auto flex max-w-md flex-col">{header}</div>;

  if (!saved || status === 'gone') return (
    <div className="chat-screen fixed inset-x-0 mx-auto flex max-w-md flex-col">
      {header}
      <main className="flex flex-1 flex-col justify-center px-4">
        <form onSubmit={start} className="glass-card space-y-3 p-5">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/15 text-primary"><Headset className="h-7 w-7" /></div>
          <p className="text-center text-sm text-muted-foreground">{L.intro}</p>
          {account ? <>
            <ConfirmedAccount account={account} onChange={() => { saveConfirmedAccount(null); setAccount(null); }} />
            <Button className="w-full" disabled={busy}><Headset className="h-4 w-4" />{busy ? '…' : L.start}</Button>
            <Button asChild type="button" variant="outline" className="w-full"><Link to="/auth" search={{ next: undefined }} onClick={askRecoveryCode}><KeyRound className="h-4 w-4" />{ru ? 'Запросить код' : 'Cere cod'}</Link></Button>
          </> : <>
            <input className={field} inputMode="numeric" required minLength={5} maxLength={15} placeholder="Free Fire ID" aria-label="Free Fire ID" value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ''))} />
            <Button className="w-full" disabled={uid.length < 5}>{ru ? 'Найти аккаунт' : 'Caută contul'}</Button>
          </>}
        </form>
        {scanning && <AccountScanner uid={uid} onClose={() => setScanning(false)} onConfirm={(found) => { saveConfirmedAccount(found); setAccount(found); setUid(found.uid); setScanning(false); }} />}
      </main>
    </div>
  );

  const lastCodeId = [...messages].reverse().find((m) => m.kind === 'code')?.id;
  const bubble = (m: SupportMessage) => {
    if (m.kind === 'event') return <p key={m.id} className="mx-auto max-w-[85%] rounded-full bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">{supportEventText(m.body, ru)}</p>;
    if (m.kind === 'code') {
      const active = m.id === lastCodeId && !!deadline && seconds > 0;
      return (
        <div key={m.id} className="glass-card mr-auto w-full max-w-[85%] space-y-2 p-4" data-testid="support-code">
          <p className="text-xs text-muted-foreground">{L.code}</p>
          {active ? <>
            <p className="font-display text-3xl tracking-[0.3em] text-secondary">{deadline.value}</p>
            <p className="text-xs text-muted-foreground" aria-live="polite">{L.valid} {seconds}s</p>
            <Button type="button" variant="outline" className="w-full" onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? L.copied : L.copy}</Button>
          </> : <p className="text-sm text-destructive">{L.expired}</p>}
        </div>
      );
    }
    const mine = m.sender === 'user';
    let url = m.imageUrl;
    if (m.kind === 'image' && url) { const kept = images.current.get(m.id); if (kept) url = kept; else images.current.set(m.id, url); }
    return (
      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
        {!mine && <span className="mb-0.5 px-1 text-[11px] text-muted-foreground">{m.sender === 'admin' ? L.adminLabel : L.aiLabel}</span>}
        <div className={`dm-bubble max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-primary text-primary-foreground' : m.sender === 'admin' ? 'border border-secondary/50 bg-card' : 'bg-card'}`}>
          {m.kind === 'image' ? (url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={L.photo} className="max-h-64 rounded-xl" /></a> : L.photo) : m.body}
        </div>
      </div>
    );
  };

  return (
    <div className="chat-screen fixed inset-x-0 mx-auto flex max-w-md flex-col">
      {header}
      <main className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {q.isPending ? <p role="status" className="text-center text-muted-foreground">…</p> : q.isError && !q.data ? <ReadFailure onRetry={() => q.refetch()} /> : messages.map(bubble)}
        {busy && status === 'ai' && <p className="px-1 text-xs text-muted-foreground" role="status">{L.typing}</p>}
        <div ref={end} />
      </main>
      {status === 'closed' ? (
        <div className="shrink-0 space-y-2 p-3">
          <Button className="w-full" onClick={reset}>{L.again}</Button>
        </div>
      ) : <>
        {deadline && seconds > 0 && (
          <form onSubmit={finish} className="shrink-0 space-y-2 border-t border-border bg-card p-3">
            <input className={`${field} text-center font-display text-xl`} aria-label={L.enter} placeholder={L.enter} autoComplete="one-time-code" inputMode="numeric" required minLength={6} maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <div className="grid grid-cols-2 gap-2">
              <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.pw} aria-label={L.pw} value={pw} onChange={(e) => setPw(e.target.value)} />
              <input className={field} type="password" autoComplete="new-password" required minLength={6} maxLength={72} placeholder={L.pw2} aria-label={L.pw2} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <Button className="w-full" disabled={busy || code.length !== 6}>{L.recover} · {seconds}s</Button>
          </form>
        )}
        {status === 'ai' && (
          <div className="shrink-0 px-3 pt-2">
            <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={human}><Headset />{L.askHuman}</Button>
          </div>
        )}
        <ChatComposer value={text} onChange={setText} onSend={submit} onPhoto={photo} uploadProgress={progress} disabled={busy} maxLength={1000} />
      </>}
    </div>
  );
}
