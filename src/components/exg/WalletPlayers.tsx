import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronDown, ChevronRight, Gem, Search, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { readWalletPlayers } from '@/lib/wallet.functions';
import type { FfProfileTarget } from './FfProfile';
import { StoredAvatar } from './Img';
import { ReadFailure } from './ReadFailure';

export function WalletPlayers({ onProfile }: { onProfile: (target: FfProfileTarget) => void }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const number = (n: number) => n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'ro-RO');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => { const timer = window.setTimeout(() => setQuery(search.trim()), 300); return () => window.clearTimeout(timer); }, [search]);
  const read = useServerFn(readWalletPlayers);
  const q = useInfiniteQuery({
    queryKey: ['wallet-players', userId, query],
    queryFn: ({ pageParam }) => read({ data: { query, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: page => page.nextOffset ?? undefined,
    enabled: Boolean(userId),
    staleTime: 15000,
  });
  const players = q.data?.pages.flatMap(page => page.players) ?? [];
  return <main className="mx-auto flex w-full max-w-2xl min-h-0 flex-1 flex-col">
    <section className="shrink-0 space-y-3 border-b border-border px-5 py-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="min-w-0"><p className="font-display">EX GAMING</p><p className="text-xs text-muted-foreground">{L('Total diamante câștigate', 'Всего выигранных алмазов')}</p></div><span className="flex shrink-0 items-center gap-2 text-sm text-secondary"><Users className="h-5 w-5" aria-hidden />{q.data ? number(q.data.pages[0]?.total ?? 0) : '—'}</span></div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" aria-hidden /><Input maxLength={40} aria-label={L('Caută jucător după nume sau ID', 'Поиск игрока по имени или ID')} placeholder={L('Nume sau Free Fire ID', 'Имя или Free Fire ID')} value={search} onChange={e => setSearch(e.target.value)} className="h-11 pl-10 pr-11" />{search && <Button variant="ghost" size="icon" className="absolute right-0 top-0 h-11 w-11" aria-label={L('Șterge căutarea', 'Очистить поиск')} onClick={() => setSearch('')}><X className="h-4 w-4" /></Button>}</div>
    </section>
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(2rem,env(safe-area-inset-bottom))]" aria-busy={q.isFetching}>
      {q.isError && q.data && <ReadFailure busy={q.isFetching} onRetry={() => q.refetch()}/>}
      {q.isPending ? <p className="py-8 text-center text-sm text-muted-foreground">{L('Se încarcă jucătorii…', 'Загрузка игроков…')}</p> : q.isError && !q.data ? <div className="space-y-3 py-8 text-center"><p role="alert">{L('Lista nu poate fi încărcată acum.', 'Сейчас список недоступен.')}</p><Button variant="outline" onClick={() => q.refetch()}>{L('Reîncearcă', 'Повторить')}</Button></div> : !players.length ? <div className="space-y-3 py-12 text-center text-muted-foreground"><Users className="mx-auto h-8 w-8" aria-hidden /><p>{L('Niciun jucător găsit.', 'Игроки не найдены.')}</p></div> : <ul className="divide-y divide-border">{players.map(p => <li key={p.id}>
        <Button variant="ghost" className="grid h-auto min-h-20 w-full grid-cols-[auto_minmax(0,1fr)_auto] gap-3 rounded-none px-0 py-4 text-left" aria-label={`${L('Profil', 'Профиль')} ${p.nickname ?? 'EX GAMING'}`} onClick={() => onProfile({ userId: p.id, uid: p.uid, nickname: p.nickname, level: p.level, region: p.region, avatar: p.avatar, registered: true })}>
          <StoredAvatar bucket="avatars" path={p.avatar} fallback={p.nickname ?? 'EX'} className="h-12 w-12 shrink-0" />
          <div className="min-w-0"><p className="truncate font-semibold">{p.nickname ?? 'EX GAMING'}{p.id === userId && <span className="ml-2 text-xs text-secondary">{L('Tu', 'Ты')}</span>}</p><p className="truncate text-xs text-muted-foreground">{p.uid ? `ID ${p.uid}` : 'EX GAMING'}{p.level != null ? ` · Lv.${p.level}` : ''}</p></div>
          <div className="flex shrink-0 items-center gap-1.5"><span className="flex items-center gap-1 font-display text-sm text-gold"><Gem className="h-4 w-4 shrink-0" aria-hidden />{number(p.totalWon)}</span><ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden /></div>
        </Button>
      </li>)}</ul>}
      {q.hasNextPage && <Button variant="outline" className="mt-5 w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}><ChevronDown />{q.isFetchingNextPage ? '…' : L('Mai mulți jucători', 'Больше игроков')}</Button>}
    </div>
  </main>;
}