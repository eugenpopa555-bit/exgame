import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Bug, Check, Copy, Heart, Lightbulb, MessageSquareText, Search, Settings2, ShieldOff, Users } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/data';
import { adminExaiAccounts, adminExaiBlock, adminExaiFeedback, adminExaiFeedbackMark, adminExaiOverview } from '@/lib/exai-feedback.functions';
import { FEEDBACK_KINDS, type FeedbackKind, type FeedbackRow } from '@/lib/exai-feedback';
import { ReadFailure } from '@/components/exg/ReadFailure';
import { SearchAdmin } from '@/components/exg/SearchAdmin';
import { AiCreditAdmin } from '@/components/exg/AiCreditAdmin';
import { btnGhost, btnSm, field } from '@/components/exg/ui';

const KIND = {
  like: { icon: Heart, ro: 'Ce le place', ru: 'Что нравится', tone: 'bg-secondary/15 text-secondary' },
  wish: { icon: Lightbulb, ro: 'Ce să adăugăm', ru: 'Что добавить', tone: 'bg-primary/10 text-primary' },
  problem: { icon: Bug, ro: 'Probleme', ru: 'Проблемы', tone: 'bg-destructive/10 text-destructive' },
} as const;
const TABS = [{ id: 'messages', icon: MessageSquareText, ro: 'Mesaje', ru: 'Сообщения' }, { id: 'accounts', icon: Users, ro: 'Conturi', ru: 'Аккаунты' }, { id: 'services', icon: Settings2, ro: 'Servicii', ru: 'Сервисы' }] as const;
type Tab = (typeof TABS)[number]['id'];

const asText = (row: FeedbackRow) => `[${row.kind}] ${row.createdAt.slice(0, 16).replace('T', ' ')} · ${row.name ? `${row.name} · ` : ''}${row.email}\n${row.body}`;
async function copy(text: string, ok: string, bad: string) {
  try { await navigator.clipboard.writeText(text); toast.success(ok); } catch { toast.error(bad); }
}

/** The EX AI admin: what account holders wrote, the accounts themselves, and the services EX AI uses. */
export function ExaiAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const L = (ro: string, russian: string) => (ru ? russian : ro);
  const [tab, setTab] = useState<Tab>('messages');
  const overview = useQuery({ queryKey: ['exai-admin-overview'], queryFn: useServerFn(adminExaiOverview), staleTime: 30_000 });
  const stats = overview.data;
  const tile = (label: string, value: number | undefined) => <li className="glass-card min-w-0 p-3 text-center"><strong className="block truncate text-2xl">{value ?? '–'}</strong><small className="block text-xs text-muted-foreground">{label}</small></li>;
  return <div className="space-y-4">
    {overview.isError ? <ReadFailure onRetry={() => overview.refetch()} /> : <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {tile(L('Mesaje noi', 'Новые сообщения'), stats?.feedbackNew)}
      {tile(L('Conturi', 'Аккаунты'), stats?.accounts)}
      {tile(L('Activi în 24 h', 'Активны за 24 ч'), stats?.activeToday)}
      {tile(L('Întrebări în 24 h', 'Вопросы за 24 ч'), stats?.messagesToday)}
      {tile(L('Conversații', 'Чаты'), stats?.chats)}
    </ul>}
    <div className="grid grid-cols-3 gap-1 rounded-full border border-border bg-card p-1" role="tablist">
      {TABS.map(({ id, icon: Icon, ro, ru: russian }) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`inline-flex min-w-0 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-sm font-semibold ${tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`} onClick={() => setTab(id)}><Icon className="h-4 w-4 shrink-0" /><span className="truncate">{L(ro, russian)}</span></button>)}
    </div>
    {tab === 'messages' && <Messages L={L} lang={lang} />}
    {tab === 'accounts' && <Accounts L={L} lang={lang} />}
    {tab === 'services' && <div className="space-y-3"><AiCreditAdmin /><SearchAdmin /></div>}
  </div>;
}

type Say = (ro: string, ru: string) => string;

function Messages({ L, lang }: { L: Say; lang: 'ro' | 'ru' }) {
  const list = useServerFn(adminExaiFeedback), mark = useServerFn(adminExaiFeedbackMark);
  const client = useQueryClient();
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['exai-admin-feedback', kind],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => list({ data: { kind, before: pageParam } }),
    getNextPageParam: (page) => (page.more ? page.rows.at(-1)?.createdAt ?? null : null),
  });
  const rows = q.data?.pages.flatMap((page) => page.rows) ?? [];
  const failed = () => toast.error(L('Nu s-a putut salva, încearcă din nou', 'Не удалось сохранить, попробуйте ещё раз'));
  const done = useMutation({
    mutationFn: (input: { id: string; done: boolean }) => mark({ data: input }),
    onError: failed,
    onSuccess: async (reply) => { if (!reply.ok) { failed(); return; } await Promise.all([client.invalidateQueries({ queryKey: ['exai-admin-feedback'] }), client.invalidateQueries({ queryKey: ['exai-admin-overview'] })]); },
  });
  const copied = L('Copiat', 'Скопировано'), notCopied = L('Nu s-a putut copia', 'Не удалось скопировать');
  const chip = (id: FeedbackKind | null, label: string) => <button key={id ?? 'all'} type="button" aria-pressed={kind === id} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${kind === id ? 'bg-foreground text-background' : 'border border-border bg-card'}`} onClick={() => setKind(id)}>{label}</button>;
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      {chip(null, L('Toate', 'Все'))}{FEEDBACK_KINDS.map((id) => chip(id, L(KIND[id].ro, KIND[id].ru)))}
      {rows.length > 0 && <button type="button" className={`${btnGhost} ml-auto inline-flex items-center gap-1`} onClick={() => void copy(rows.map(asText).join('\n\n'), copied, notCopied)}><Copy className="h-3.5 w-3.5" />{L('Copiază tot', 'Скопировать всё')}</button>}
    </div>
    {q.isPending ? null : q.isError ? <ReadFailure onRetry={() => q.refetch()} /> : rows.length === 0 ? <p className="glass-card p-6 text-center text-sm text-muted-foreground">{L('Încă nu a scris nimeni.', 'Пока никто не написал.')}</p> : <ul className="space-y-2">
      {rows.map((row) => { const Icon = KIND[row.kind].icon; return <li key={row.id} className={`glass-card space-y-2 p-4 ${row.status === 'done' ? 'opacity-60' : ''}`}>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${KIND[row.kind].tone}`}><Icon className="h-3.5 w-3.5" />{L(KIND[row.kind].ro, KIND[row.kind].ru)}</span>
          <small className="truncate text-right text-xs text-muted-foreground">{fmtDate(row.createdAt, lang)}</small>
        </div>
        <p className="whitespace-pre-wrap break-words text-sm">{row.body}</p>
        <p className="break-all text-xs text-muted-foreground">{row.name ? `${row.name} · ` : ''}<a className="text-primary underline" href={`mailto:${row.email}?subject=EX%20AI`}>{row.email}</a>{row.device ? ` · ${row.device.slice(0, 120)}` : ''}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btnGhost} inline-flex items-center gap-1`} onClick={() => void copy(asText(row), copied, notCopied)}><Copy className="h-3.5 w-3.5" />{L('Copiază', 'Копировать')}</button>
          <button type="button" className={`${row.status === 'done' ? btnGhost : btnSm} inline-flex items-center gap-1`} disabled={done.isPending} onClick={() => done.mutate({ id: row.id, done: row.status !== 'done' })}><Check className="h-3.5 w-3.5" />{row.status === 'done' ? L('Marchează ca nou', 'Вернуть в новые') : L('Rezolvat', 'Решено')}</button>
        </div>
      </li>; })}
    </ul>}
    {q.hasNextPage && <button type="button" className={`${btnGhost} mx-auto block`} disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{L('Arată mai multe', 'Показать ещё')}</button>}
  </section>;
}

function Accounts({ L, lang }: { L: Say; lang: 'ro' | 'ru' }) {
  const list = useServerFn(adminExaiAccounts), block = useServerFn(adminExaiBlock);
  const client = useQueryClient();
  const [typed, setTyped] = useState('');
  const [find, setFind] = useState('');
  const q = useQuery({ queryKey: ['exai-admin-accounts', find], queryFn: () => list({ data: { find } }) });
  const failed = () => toast.error(L('Nu s-a putut salva, încearcă din nou', 'Не удалось сохранить, попробуйте ещё раз'));
  const change = useMutation({
    mutationFn: (input: { id: string; blocked: boolean }) => block({ data: input }),
    onError: failed,
    onSuccess: async (reply) => { if (!reply.ok) { failed(); return; } await client.invalidateQueries({ queryKey: ['exai-admin-accounts'] }); },
  });
  return <section className="space-y-3">
    <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(event) => { event.preventDefault(); setFind(typed.trim()); }}>
      <input className={field} type="search" value={typed} placeholder={L('Caută după adresa de e-mail', 'Поиск по e-mail')} aria-label={L('Caută după adresa de e-mail', 'Поиск по e-mail')} onChange={(event) => setTyped(event.target.value)} />
      <button type="submit" className={`${btnSm} inline-flex items-center gap-1 px-4`}><Search className="h-4 w-4" />{L('Caută', 'Найти')}</button>
    </form>
    <p className="text-xs text-muted-foreground">{L('Apar cele mai recente 60 de conturi; folosește căutarea pentru altele.', 'Показаны 60 последних аккаунтов; для других используйте поиск.')}</p>
    {q.isPending ? null : q.isError ? <ReadFailure onRetry={() => q.refetch()} /> : q.data.rows.length === 0 ? <p className="glass-card p-6 text-center text-sm text-muted-foreground">{L('Niciun cont găsit.', 'Аккаунты не найдены.')}</p> : <ul className="space-y-2">
      {q.data.rows.map((row) => <li key={row.id} className="glass-card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3">
        <span className="min-w-0">
          <strong className="block truncate text-sm">{row.name ?? row.email}</strong>
          <small className="block truncate text-xs text-muted-foreground">{row.email}</small>
          <small className="block truncate text-xs text-muted-foreground">{L('Văzut', 'Был')}: {row.lastSeenAt ? fmtDate(row.lastSeenAt, lang) : '–'} · {L('Creat', 'Создан')}: {fmtDate(row.createdAt, lang)}</small>
        </span>
        <button type="button" className={`${btnGhost} inline-flex shrink-0 items-center gap-1 ${row.blocked ? '' : 'text-destructive'}`} disabled={change.isPending} onClick={() => { if (row.blocked || confirm(L(`Blochezi contul ${row.email}?`, `Заблокировать аккаунт ${row.email}?`))) change.mutate({ id: row.id, blocked: !row.blocked }); }}><ShieldOff className="h-3.5 w-3.5" />{row.blocked ? L('Deblochează', 'Разблокировать') : L('Blochează', 'Заблокировать')}</button>
      </li>)}
    </ul>}
  </section>;
}
