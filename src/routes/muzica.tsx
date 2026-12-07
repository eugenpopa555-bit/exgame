import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, Heart, Music2, Search, Loader2, History, X, ListMusic, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getMusicPlaylist, listCommunityMusic, listMusicFavorites, saveMusicFavorite, searchMusic, setMusicPlaylist } from '@/lib/music.functions';
import { MusicPreview, useMusic, useMusicControls } from '@/components/exg/MusicPlayer';
import { MusicShare } from '@/components/exg/MusicShare';
import { musicHistorySchema, rememberMusicSearch, recommendedMusic, mergeMusicTracks, musicRecommendationQuery, type MusicTrack } from '@/lib/music';
import { musicPlaybackPath, musicShareSearch } from '@/lib/music-share';

function titleText(value: string) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#39|#x27);/g, entity => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&#39;': "'", '&#x27;': "'" })[entity] ?? entity);
}

export const Route = createFileRoute('/muzica')({
  staticData: { sitemap: false },
  validateSearch: musicShareSearch,
  head: () => ({ meta: [
    { title: 'EX GAMING — Muzică YouTube' }, { name: 'description', content: 'Ascultă playlistul comun EX GAMING, caută videoclipuri YouTube și păstrează piesele favorite.' },
    { property: "og:title", content: 'EX GAMING — Muzică YouTube' }, { property: "og:description", content: 'Playlist comun, căutare YouTube și colecția ta de piese favorite.' },
    { property: "og:type", content: 'website' }, { name: "twitter:card", content: 'summary_large_image' },
  ] }),
  component: MusicGate,
});
function MusicGate() {
  const { ready, userId } = useAuth();
  const shared = Route.useSearch();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: shared.song ? musicPlaybackPath({ videoId: shared.song, title: shared.title ?? 'Muzică', channelTitle: shared.artist ?? '' }) : '/muzica' }} replace />;
  return <MusicPage />;
}
function MusicPage() {
  const { userId, isAdmin } = useAuth(); const { lang } = useI18n(); const ru = lang === 'ru';
  const { track, select } = useMusic();
  const shared = Route.useSearch();
  useEffect(() => {
    if (shared.song) select({ videoId: shared.song, title: shared.title ?? 'Muzică', channelTitle: shared.artist ?? '' });
  }, [shared.song, shared.title, shared.artist, select]);
  const search = useServerFn(searchMusic); const save = useServerFn(saveMusicFavorite); const choose = useServerFn(setMusicPlaylist);
  const client = useQueryClient();
  const favorites = useQuery({ queryKey: ['music-favorites', userId], queryFn: () => listMusicFavorites(), enabled: !!userId });
  const community = useInfiniteQuery({ queryKey: ['music-community'], initialPageParam: 0, queryFn: ({ pageParam }) => listCommunityMusic({ data: { offset: pageParam } }), getNextPageParam: (page, pages) => page.length === 100 && pages.length < 101 ? pages.length * 100 : undefined, staleTime: 60_000 });
  const playlist = useQuery({ queryKey: ['music-playlist'], queryFn: () => getMusicPlaylist() });
  const [input, setInput] = useState(''); const [query, setQuery] = useState('');
  const [items, setItems] = useState<MusicTrack[]>([]); const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState(''); const [tab, setTab] = useState<'playlist' | 'search' | 'favorites'>('playlist');
  const [recent, setRecent] = useState<string[]>([]);
  const [restored, setRestored] = useState(false);
  const [link, setLink] = useState(''); const [linkBusy, setLinkBusy] = useState(false);
  const [confirmTrack, setConfirmTrack] = useState<MusicTrack | null>(null);
  const historyKey = `exg-music-history:${userId}`;
  useEffect(() => {
    setRestored(false);
    try {
      const saved = musicHistorySchema.safeParse(JSON.parse(localStorage.getItem(historyKey) ?? 'null'));
      if (saved.success) { setRecent(saved.data.recent); setInput(saved.data.query); setQuery(saved.data.query); setItems(saved.data.items); setNext(saved.data.next); }
    } catch { /* Unavailable device storage must not block search. */ }
    setRestored(true);
  }, [historyKey]);
  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem(historyKey, JSON.stringify({ recent, query, items: items.slice(0, 90), next })); } catch { /* Search remains usable without storage. */ }
  }, [historyKey, restored, recent, query, items, next]);
  const recommendationSeed = musicRecommendationQuery(recent, favorites.data ?? []);
  const recommendations = useQuery({ queryKey: ['music-recommendations', userId, recommendationSeed], queryFn: () => search({ data: { query: recommendationSeed } }), enabled: restored && !!recommendationSeed, staleTime: 30 * 60_000 });
  const suggestions = useMemo(() => (recommendations.data?.tracks ?? recommendedMusic).slice(0, 8), [recommendations.data?.tracks]);
  async function run(page?: string, requested?: string) {
    const value = page ? query : (requested ?? input).trim(); if (!value || busy) return;
    setBusy(true); setError(''); setTab('search');
    if (!page) setInput(value);
    try {
      const result = await search({ data: { query: value, page } });
      if (result.error) { setError(ru ? 'Поиск YouTube недоступен. Попробуйте позже.' : 'Căutarea YouTube nu este disponibilă. Încearcă mai târziu.'); return; }
      if (!page) setRecent(previous => rememberMusicSearch(previous, value));
      setItems(previous => page ? [...new Map([...previous, ...result.tracks].map(item => [item.videoId, item])).values()] : result.tracks);
      setNext(result.next); setQuery(value);
    } catch { setError(ru ? 'Поиск не выполнен.' : 'Căutarea nu a reușit.'); }
    finally { setBusy(false); }
  }
  function favorite(item: MusicTrack) {
    if (favorites.data?.some(f => f.videoId === item.videoId)) void persistFavorite(item);
    else setConfirmTrack(item);
  }
  async function persistFavorite(item: MusicTrack) {
    if (saving) return; setSaving(item.videoId); setError('');
    const adding = !favorites.data?.some(f => f.videoId === item.videoId);
    try { await save({ data: { track: item, favorite: adding } }); await Promise.all([client.invalidateQueries({ queryKey: ['music-favorites', userId] }), client.invalidateQueries({ queryKey: ['music-community'] })]); if (adding) { setTab('favorites'); setConfirmTrack(null); } }
    catch { setError(ru ? 'Не удалось сохранить избранное.' : 'Nu s-au putut salva favoritele.'); }
    finally { setSaving(null); }
  }
  async function choosePlaylist(value: string) {
    if (linkBusy) return; setLinkBusy(true); setError('');
    try { await choose({ data: { link: value } }); setLink(''); await client.invalidateQueries({ queryKey: ['music-playlist'] }); }
    catch { setError(ru ? 'Плейлист не сохранён. Проверьте ссылку.' : 'Playlistul nu s-a salvat. Verifică linkul.'); }
    finally { setLinkBusy(false); }
  }
  const playlistTracks = useMemo(() => mergeMusicTracks(community.data?.pages.flat() ?? [], playlist.data?.tracks ?? []), [community.data?.pages, playlist.data?.tracks]);
  const shown = useMemo(() => tab === 'favorites' ? favorites.data ?? [] : tab === 'playlist' ? (playlistTracks.length ? playlistTracks : recommendedMusic) : query ? items : recommendedMusic, [tab, favorites.data, playlistTracks, query, items]);
  const playbackQueue = useMemo(() => mergeMusicTracks(shown, suggestions), [shown, suggestions]);
  useMusicControls({ queue: playbackQueue, liked: !!track && !!favorites.data?.some(f => f.videoId === track.videoId), saving: saving !== null, onFavorite: item => void favorite(item) });
  return <main className="min-h-dvh bg-background pb-64">
    <header className="sticky top-0 z-50 h-28 border-b border-border bg-background px-4 [@media(max-height:550px)]:static">
      <div className="flex h-16 items-center gap-2">
        <Button variant="ghost" size="icon" asChild><Link to="/stiri" aria-label={ru ? 'Назад' : 'Înapoi'}><ArrowLeft /></Link></Button>
        <h1 className="sr-only">{ru ? 'Музыка' : 'Muzică'}</h1>
        <form className="flex min-w-0 flex-1 gap-2" onSubmit={event => { event.preventDefault(); void run(); }}>
          <input aria-label={ru ? 'Поиск музыки' : 'Caută muzică'} placeholder={ru ? 'Песня, исполнитель…' : 'Piesă, artist…'} value={input} maxLength={120} onChange={event => setInput(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={busy || !input.trim()} aria-label={ru ? 'Искать' : 'Caută'}>{busy ? <Loader2 className="animate-spin" /> : <Search />}</Button>
        </form>
      </div>
      <section className="flex h-12 items-center gap-2" aria-label={ru ? 'Недавние поиски' : 'Căutări recente'}>
        <History className="h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">{recent.length ? recent.map(value => <Button key={value} variant="ghost" className="h-8 shrink-0 text-xs" disabled={busy} onClick={() => void run(undefined, value)}>{value}</Button>) : <span className="text-xs text-muted-foreground">{ru ? 'Недавние поиски' : 'Căutări recente'}</span>}</div>
        {!!recent.length && <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={ru ? 'Очистить недавние поиски' : 'Șterge căutările recente'} onClick={() => setRecent([])}><X className="h-4 w-4" /></Button>}
      </section>
    </header>
    <div className="px-4 pt-4">
      {track ? <div aria-hidden="true" className="mb-6 h-[calc(max(200px,56.25vw)+64px)] max-h-[316px] w-full" /> : <MusicPreview />}
      <div className="mb-4 grid grid-cols-2 gap-2 border-b border-border pb-3">
        <Button variant={tab === 'playlist' ? 'secondary' : 'ghost'} onClick={() => setTab('playlist')}><ListMusic />{ru ? 'Плейлист' : 'Playlist'}</Button>
        <Button variant={tab === 'favorites' ? 'secondary' : 'ghost'} onClick={() => setTab('favorites')}><Heart />{ru ? 'Избранное' : 'Favorite'}{favorites.data?.length ? ` · ${favorites.data.length}` : ''}</Button>
      </div>
      {tab === 'playlist' && <section className="mb-5" aria-label={ru ? 'Для вас' : 'Pentru tine'}>
        <h2 className="mb-3 text-sm font-semibold">{ru ? 'Для вас' : 'Pentru tine'}</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">{suggestions.map(item => <Button key={item.videoId} variant="ghost" className="h-auto w-28 shrink-0 flex-col items-start gap-2 whitespace-normal p-0 text-left" aria-label={`${ru ? 'Воспроизвести' : 'Ascultă'} ${item.title}`} onClick={() => select(item)}><img src={`https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`} alt="" loading="lazy" className="aspect-video w-full rounded-md object-cover" /><span className="line-clamp-2 text-xs">{titleText(item.title)}</span></Button>)}</div>
      </section>}
      {tab === 'playlist' && isAdmin && <section className="mb-5 rounded-lg border border-border bg-card p-3" aria-label={ru ? 'Настройки общего плейлиста' : 'Setări playlist comun'}>
        <h2 className="mb-2 text-sm font-semibold">{ru ? 'Общий плейлист' : 'Playlist comun'}</h2>
        <p className="mb-3 text-xs text-muted-foreground">{ru ? 'Вставьте ссылку на плейлист YouTube или YouTube Music. Её слышат все игроки.' : 'Lipește linkul unui playlist YouTube sau YouTube Music. Toți jucătorii îl vor asculta.'}</p>
        <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void choosePlaylist(link); }}>
          <input aria-label={ru ? 'Ссылка плейлиста' : 'Link playlist'} placeholder="https://music.youtube.com/playlist?list=…" value={link} maxLength={300} onChange={event => setLink(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <Button type="submit" disabled={linkBusy || !link.trim()}>{linkBusy ? <Loader2 className="animate-spin" /> : ru ? 'Сохранить' : 'Salvează'}</Button>
        </form>
        {playlist.data?.playlistId && <Button variant="outline" className="mt-3 w-full" disabled={linkBusy} onClick={() => void choosePlaylist('')}><Trash2 />{ru ? 'Удалить общий плейлист' : 'Șterge playlistul comun'}</Button>}
      </section>}
      <div className="mb-2 flex items-center gap-2"><Music2 className="h-5 w-5 text-primary" /><h2 className="text-lg font-semibold">{tab === 'favorites' ? (ru ? 'Избранное' : 'Favorite') : tab === 'playlist' ? (playlistTracks.length ? (ru ? 'Общий плейлист' : 'Playlist comun') : (ru ? 'Рекомендуемые песни' : 'Piese recomandate')) : query ? (ru ? 'Результаты' : 'Rezultate') : (ru ? 'Рекомендуемые песни' : 'Piese recomandate')}</h2>{query && tab === 'search' && <Button variant="ghost" size="icon" className="ml-auto" aria-label={ru ? 'Показать рекомендации' : 'Arată recomandările'} onClick={() => { setQuery(''); setItems([]); setInput(''); setNext(null); }}><X /></Button>}</div>
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      {favorites.isError && tab === 'favorites' && <p role="alert" className="text-destructive">{ru ? 'Избранное недоступно.' : 'Favoritele nu sunt disponibile.'}<Button variant="outline" onClick={() => void favorites.refetch()}>{ru ? 'Повторить' : 'Reîncearcă'}</Button></p>}
      {playlist.isError && tab === 'playlist' && <p role="alert" className="text-destructive">{ru ? 'Плейлист временно недоступен.' : 'Playlistul este temporar indisponibil.'}<Button variant="outline" onClick={() => void playlist.refetch()}>{ru ? 'Повторить' : 'Reîncearcă'}</Button></p>}
      {tab === 'playlist' && community.isPending && <p className="mb-4 text-sm text-muted-foreground">{ru ? 'Загрузка плейлиста…' : 'Se încarcă playlistul…'}</p>}
      {tab === 'playlist' && community.isError && <p role="alert" className="text-destructive">{ru ? 'Общий плейлист недоступен.' : 'Playlistul comunității nu este disponibil.'}<Button variant="ghost" onClick={() => void community.refetch()}>{ru ? 'Повторить' : 'Reîncearcă'}</Button></p>}
      <div className="divide-y divide-border">
        {shown.map(item => { const liked = favorites.data?.some(f => f.videoId === item.videoId); return <article key={item.videoId} className="flex items-center gap-2 py-3">
          <Button variant="ghost" className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md p-0" aria-label={`${ru ? 'Воспроизвести' : 'Ascultă'} ${item.title}`} onClick={() => select(item)}><img src={`https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover" /></Button>
          <div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold leading-5">{titleText(item.title)}</h2><p className="mt-1 break-words text-xs text-muted-foreground">{titleText(item.channelTitle)}</p>{track?.videoId === item.videoId && <span className="text-xs text-primary">{ru ? 'В плеере' : 'În player'}</span>}</div>
          <Button variant="ghost" size="icon" className={liked ? 'shrink-0 text-destructive' : 'shrink-0'} aria-label={`${liked ? (ru ? 'Удалить из избранного' : 'Șterge din favorite') : (ru ? 'В избранное' : 'Adaugă la favorite')} ${item.title}`} aria-pressed={!!liked} disabled={saving !== null} onClick={() => void favorite(item)}>{saving === item.videoId ? <Loader2 className="animate-spin" /> : <Heart fill={liked ? 'currentColor' : 'none'} />}</Button>
          <MusicShare track={item} />
        </article>; })}
      </div>
      {!shown.length && !busy && !error && !playlist.isError && !favorites.isError && !community.isError && <div className="py-12 text-center text-muted-foreground"><Music2 className="mx-auto mb-4 h-10 w-10 text-primary" /><p>{tab === 'favorites' ? (ru ? 'Пока нет избранных песен' : 'Nicio piesă favorită încă') : query ? (ru ? 'Ничего не найдено' : 'Niciun rezultat') : (ru ? 'YouTube · Музыка и видео' : 'YouTube · Muzică și videoclipuri')}</p></div>}
      {tab === 'playlist' && community.hasNextPage && <Button variant="outline" className="mt-5 w-full" disabled={community.isFetchingNextPage} onClick={() => void community.fetchNextPage()}>{ru ? 'Больше песен' : 'Mai multe piese'}</Button>}
      {next && tab === 'search' && <Button variant="outline" className="mt-5 w-full" disabled={busy} onClick={() => void run(next)}>{busy ? <Loader2 className="animate-spin" /> : ru ? 'Больше результатов' : 'Mai multe rezultate'}</Button>}
    </div>
    {confirmTrack && <div className="fixed inset-0 z-[110] grid place-items-center bg-background/80 p-4" onClick={() => { if (!saving) setConfirmTrack(null); }}>
      <section role="dialog" aria-modal="true" aria-label={ru ? 'Добавить в избранное' : 'Adaugă la favorite'} className="w-full max-w-sm rounded-lg border border-border bg-card p-5" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-2"><h2 className="min-w-0 flex-1 break-words font-semibold">{titleText(confirmTrack.title)}</h2><Button variant="ghost" size="icon" disabled={saving !== null} aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => setConfirmTrack(null)}><X /></Button></div>
        <input readOnly aria-label={ru ? 'Ссылка песни' : 'Linkul piesei'} value={`https://www.youtube.com/watch?v=${confirmTrack.videoId}`} className="mb-3 w-full rounded-md border border-input bg-background p-3 text-sm" />
        <p className="mb-4 text-sm text-muted-foreground">{ru ? 'Сохраняется ссылка YouTube, не MP3. Конвертация и офлайн-загрузка недоступны.' : 'Se salvează linkul YouTube, nu un MP3. Conversia și descărcarea offline nu sunt disponibile.'}</p>
        {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
        <Button className="w-full" disabled={saving !== null} onClick={() => void persistFavorite(confirmTrack)}>{saving ? <Loader2 className="animate-spin" /> : <Heart />}{ru ? 'Добавить в избранное' : 'Adaugă la favorite'}</Button>
      </section>
    </div>}
  </main>;
}
