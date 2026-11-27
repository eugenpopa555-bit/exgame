import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, ChevronDown, ChevronRight, Gem, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { readWalletPlayers } from '@/lib/wallet.functions';
import type { FfProfileTarget } from './FfProfile';
import { StoredAvatar } from './Img';
import { ReadFailure } from './ReadFailure';

export function WalletPlayers({ onProfile, onBack }: { onProfile: (target: FfProfileTarget) => void; onBack: () => void }) {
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
    <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 border-b border-border px-3 py-3 pt-[max(.75rem,env(safe-area-inset-top))]">
      <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={L('Înapoi la portofel', 'Назад в кошелёк')} onClick={onBack}><ArrowLeft /></Button>
      <div className="relative min-w-0"><Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-secondary" aria-hidden /><Input maxLength={40} aria-label={L('Caută jucător după nume sau ID', 'Поиск игрока по имени или ID')} placeholder={L('Nume sau Free Fire ID', 'Имя или Free Fire ID')} value={search} onChange={e => setSearch(e.target.value)} className="h-11 min-w-0 rounded-lg border-secondary/40 bg-card pl-10 pr-3 focus-visible:ring-secondary/40" /></div>
    </header>
    <section className="shrink-0 space-y-3 border-b border-border px-5 py-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="min-w-0"><h2 className="font-display text-base">{L('JUCĂTORI', 'ИГРОКИ')}</h2><p className="mt-1 text-xs text-muted-foreground">EX GAMING · {L('Total diamante câștigate', 'Всего выигранных алмазов')}</p></div><span className="flex shrink-0 items-center gap-2 text-sm text-secondary"><Users className="h-5 w-5" aria-hidden />{q.data ? number(q.data.pages[0]?.total ?? 0) : '—'}</span></div>
    </section>
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]" aria-busy={q.isFetching}>
      {q.isError && q.data && <ReadFailure busy={q.isFetching} onRetry={() => q.refetch()}/>}
      {q.isPending ? <p className="py-8 text-center text-sm text-muted-foreground">{L('Se încarcă jucătorii…', 'Загрузка игроков…')}</p> : q.isError && !q.data ? <div className="space-y-3 py-8 text-center"><p role="alert">{L('Lista nu poate fi încărcată acum.', 'Сейчас список недоступен.')}</p><Button variant="outline" onClick={() => q.refetch()}>{L('Reîncearcă', 'Повторить')}</Button></div> : !players.length ? <div className="space-y-3 py-12 text-center text-muted-foreground"><Users className="mx-auto h-8 w-8" aria-hidden /><p>{L('Niciun jucător găsit.', 'Игроки не найдены.')}</p></div> : <ul className="space-y-3">{players.map(p => <li key={p.id} className="ff-search-result">
        <Button variant="ghost" className="wallet-player-card" aria-label={`${L('Profil', 'Профиль')} ${p.nickname ?? 'EX GAMING'}`} onClick={() => onProfile({ userId: p.id, uid: p.uid, nickname: p.nickname, level: p.level, region: p.region, avatar: p.avatar, registered: true })}>
          <span className="ff-search-game-row w-full">
            <span className="ff-search-profile">
              <span className="ff-search-avatar"><StoredAvatar bucket="avatars" path={p.avatar} fallback={(p.nickname ?? 'EX').slice(0, 2).toUpperCase()} className="ff-search-avatar-image" /></span>
              <span className="ff-search-copy">
                <span className="flex min-w-0 items-center gap-2"><b className="ff-search-name">{p.nickname ?? 'EX GAMING'}</b>{p.id === userId && <span className="shrink-0 text-xs text-secondary">{L('Tu', 'Ты')}</span>}</span>
                <span className="ff-search-details"><span className="truncate text-xs">{p.uid ? `ID ${p.uid}` : 'EX GAMING'}</span><span className="ff-search-level">{L('Nv.', 'Ур.')}{p.level ?? '—'}</span></span>
              </span>
            </span>
          </span>
          <span className="ff-search-extras wallet-player-total">
            <span className="min-w-0 truncate text-xs text-muted-foreground">{L('Diamante câștigate', 'Выигранные алмазы')}</span>
            <span className="flex shrink-0 items-center gap-2"><span className="flex items-center gap-1.5 font-display text-base text-gold"><Gem aria-hidden />{number(p.totalWon)}</span><ChevronRight className="text-gold" aria-hidden /></span>
          </span>
        </Button>
      </li>)}</ul>}
      {q.hasNextPage && <Button variant="outline" className="mt-5 w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}><ChevronDown />{q.isFetchingNextPage ? '…' : L('Mai mulți jucători', 'Больше игроков')}</Button>}
    </div>
  </main>;
}