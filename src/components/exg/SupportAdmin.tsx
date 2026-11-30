import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, KeyRound, Send, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/data';
import { supportEventText, type SupportMessage, type SupportStatus } from '@/lib/support';
import { adminCloseSupport, adminJoinSupport, adminListSupport, adminReadSupport, adminSendSupport, adminSendSupportCode } from '@/lib/support.functions';
import { ReadFailure } from './ReadFailure';
import { field } from './ui';

const STATUS: Record<SupportStatus, { ro: string; ru: string; tone: string }> = {
  waiting: { ro: 'Cere un om', ru: 'Ждёт оператора', tone: 'bg-destructive text-destructive-foreground' },
  human: { ro: 'Conectat', ru: 'На связи', tone: 'bg-secondary text-secondary-foreground' },
  ai: { ro: 'Cu asistentul', ru: 'С ассистентом', tone: 'bg-muted text-muted-foreground' },
  closed: { ro: 'Închis', ru: 'Закрыт', tone: 'border border-border text-muted-foreground' },
};

export function SupportAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const list = useServerFn(adminListSupport);
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['admin-support'], queryFn: () => list(), refetchInterval: 5000 });
  if (openId) return <Conversation id={openId} onBack={() => setOpenId(null)} />;
  if (q.isPending) return <p role="status" className="p-6 text-center text-muted-foreground">…</p>;
  if (q.isError && !q.data) return <ReadFailure onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <p className="glass-card p-6 text-center text-sm text-muted-foreground">{ru ? 'Нет обращений в поддержку.' : 'Nicio conversație de suport.'}</p>;
  const order: SupportStatus[] = ['waiting', 'human', 'ai', 'closed'];
  const rows = [...q.data].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return (
    <ul className="glass-card divide-y divide-border">
      {rows.map((row) => (
        <li key={row.id}>
          <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpenId(row.id)}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{row.nickname ?? (ru ? 'Аккаунт не найден' : 'Cont negăsit')}</p>
              <p className="text-xs text-muted-foreground">ID {row.ffUid} · {fmtDate(row.updatedAt, lang)}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[row.status].tone}`}>{ru ? STATUS[row.status].ru : STATUS[row.status].ro}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Conversation({ id, onBack }: { id: string; onBack: () => void }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const read = useServerFn(adminReadSupport);
  const join = useServerFn(adminJoinSupport);
  const send = useServerFn(adminSendSupport);
  const sendCode = useServerFn(adminSendSupportCode);
  const close = useServerFn(adminCloseSupport);
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const joined = useRef(false);
  const images = useRef(new Map<string, string>());
  const end = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ['admin-support', id], queryFn: () => read({ data: { id } }), refetchInterval: 3000 });
  const ticket = q.data;
  const refresh = () => client.invalidateQueries({ queryKey: ['admin-support'] });
  const run = async (action: () => Promise<{ ok: boolean }>, failed: string) => {
    setBusy(true);
    try { const result = await action(); if (!result.ok) toast.error(failed); return result.ok; }
    catch { toast.error(failed); return false; }
    finally { setBusy(false); await refresh(); }
  };
  const failed = ru ? 'Не удалось. Повторите.' : 'Nu s-a putut. Încearcă din nou.';

  // Opening a conversation whose player asked for a human connects the administrator.
  useEffect(() => {
    if (ticket?.status !== 'waiting' || joined.current) return;
    joined.current = true;
    void run(() => join({ data: { id } }), failed);
  }, [ticket?.status]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [ticket?.messages.length]);

  if (q.isPending) return <p role="status" className="p-6 text-center text-muted-foreground">…</p>;
  if (q.isError && !q.data) return <ReadFailure onRetry={() => q.refetch()} />;
  if (!ticket) return <div className="glass-card space-y-3 p-6 text-center text-sm text-muted-foreground"><p>{ru ? 'Чат не найден.' : 'Conversația nu există.'}</p><Button variant="outline" onClick={onBack}><ArrowLeft />{ru ? 'Назад' : 'Înapoi'}</Button></div>;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText('');
    if (!(await run(() => send({ data: { id, body } }), failed))) setText(body);
  };

  const bubble = (m: SupportMessage) => {
    if (m.kind === 'event') return <p key={m.id} className="mx-auto max-w-[85%] rounded-full bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">{supportEventText(m.body, ru)}</p>;
    if (m.kind === 'code') return <p key={m.id} className="ml-auto max-w-[85%] rounded-2xl border border-secondary/50 px-3 py-2 text-sm text-secondary">🔑 {ru ? 'Код отправлен (60 с)' : 'Cod trimis (60s)'}</p>;
    const mine = m.sender === 'admin';
    let url = m.imageUrl;
    if (m.kind === 'image' && url) { const kept = images.current.get(m.id); if (kept) url = kept; else images.current.set(m.id, url); }
    return (
      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <span className="mb-0.5 px-1 text-[11px] text-muted-foreground">{m.sender === 'user' ? (ru ? 'Игрок' : 'Jucător') : m.sender === 'ai' ? (ru ? 'ИИ-ассистент' : 'Asistent AI') : (ru ? 'Вы' : 'Tu')}</span>
        <div className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-primary text-primary-foreground' : m.sender === 'ai' ? 'bg-muted' : 'bg-card border border-border'}`}>
          {m.kind === 'image' ? (url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={ru ? 'Скриншот' : 'Captură de ecran'} className="max-h-72 rounded-xl" /></a> : '🖼') : m.body}
        </div>
      </div>
    );
  };

  const closed = ticket.status === 'closed';
  return (
    <section className="glass-card flex flex-col">
      <header className="flex items-center gap-3 border-b border-border p-3">
        <Button size="icon" variant="outline" className="shrink-0 rounded-full" aria-label={ru ? 'Назад' : 'Înapoi'} onClick={onBack}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{ticket.nickname ?? (ru ? 'Аккаунт не найден' : 'Cont negăsit')}</p>
          <p className="text-xs text-muted-foreground">ID {ticket.ffUid} · {ru ? STATUS[ticket.status].ru : STATUS[ticket.status].ro}</p>
        </div>
      </header>
      <div className="max-h-[55dvh] min-h-48 space-y-3 overflow-y-auto p-3">
        {ticket.messages.map(bubble)}
        <div ref={end} />
      </div>
      {!closed && <>
        <div className="flex flex-wrap gap-2 border-t border-border p-3">
          {ticket.status === 'ai' && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => join({ data: { id } }), failed)}><UserCheck />{ru ? 'Подключиться' : 'Conectează-te'}</Button>}
          {ticket.status === 'human' && ticket.hasAccount && (
            <Button size="sm" disabled={busy || ticket.codeSecondsLeft > 0} onClick={() => run(() => sendCode({ data: { id } }), failed)}>
              <KeyRound />{ticket.codeSecondsLeft > 0 ? `${ru ? 'Код активен' : 'Cod activ'} · ${ticket.codeSecondsLeft}s` : ru ? 'Отправить код' : 'Trimite cod'}
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => close({ data: { id } }), failed)}><X />{ru ? 'Закрыть чат' : 'Închide conversația'}</Button>
        </div>
        {!ticket.hasAccount && <p className="px-3 pb-2 text-xs text-destructive">{ru ? 'С этим ID нет аккаунта — код отправить нельзя.' : 'Nu există cont cu acest ID — nu se poate trimite cod.'}</p>}
        {ticket.status === 'human' && ticket.hasAccount && <p className="px-3 pb-2 text-xs text-muted-foreground">{ru ? 'Проверьте, что это владелец аккаунта, прежде чем отправлять код.' : 'Verifică întâi că vorbești cu proprietarul contului, apoi trimite codul.'}</p>}
        <form onSubmit={submit} className="flex items-center gap-2 border-t border-border p-3">
          <input className={field} maxLength={1000} placeholder={ru ? 'Сообщение…' : 'Mesaj…'} aria-label={ru ? 'Сообщение' : 'Mesaj'} value={text} onChange={(e) => setText(e.target.value)} />
          <Button size="icon" className="shrink-0 rounded-full" disabled={busy || !text.trim()} aria-label={ru ? 'Отправить' : 'Trimite'}><Send /></Button>
        </form>
      </>}
    </section>
  );
}
