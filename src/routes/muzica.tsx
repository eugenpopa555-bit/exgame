import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, Heart, Music2, Play, Search, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { listMusicFavorites, saveMusicFavorite, searchMusic } from '@/lib/music.functions';
import { useMusic } from '@/components/exg/MusicPlayer';
import type { MusicTrack } from '@/lib/music';

function titleText(value: string) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#39|#x27);/g, entity => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&#39;': "'", '&#x27;': "'" })[entity] ?? entity);
}

export const Route = createFileRoute('/muzica')({
  head: () => ({ meta: [
    { title: 'EX GAMING — Muzică YouTube' }, { name: 'description', content: 'Caută videoclipuri YouTube și păstrează piesele favorite în EX GAMING.' },
    { property: 'og:title', content: 'EX GAMING — Muzică YouTube' }, { property: 'og:description', content: 'Videoclipuri YouTube și colecția ta de muzică favorită.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: MusicGate,
});
function MusicGate() {
  const { ready, userId } = useAuth();
  if (!ready) return null;
  if (!userId) return <Navigate to="/auth" search={{ next: '/muzica' }} replace />;
  return <MusicPage />;
}
function MusicPage() {
  const { userId } = useAuth(); const { lang } = useI18n(); const ru = lang === 'ru';
  const { track, select } = useMusic();
  const search = useServerFn(searchMusic); const save = useServerFn(saveMusicFavorite);
  const client = useQueryClient();
  const favorites = useQuery({ queryKey: ['music-favorites', userId], queryFn: () => listMusicFavorites(), enabled: !!userId });
  const [input, setInput] = useState(''); const [query, setQuery] = useState('');
  const [items, setItems] = useState<MusicTrack[]>([]); const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState(''); const [tab, setTab] = useState<'search' | 'favorites'>('search');
  async function run(page?: string) {
    const value = page ? query : input.trim(); if (!value || busy) return;
    setBusy(true); setError('');
    try {
      const result = await search({ data: { query: value, page } });
      if (result.error) setError(ru ? 'Поиск YouTube недоступен. Попробуйте позже.' : 'Căutarea YouTube nu este disponibilă. Încearcă mai târziu.');
      setItems(previous => page ? [...new Map([...previous, ...result.tracks].map(item => [item.videoId, item])).values()] : result.tracks);
      setNext(result.next); setQuery(value);
    } catch { setError(ru ? 'Поиск не выполнен.' : 'Căutarea nu a reușit.'); }
    finally { setBusy(false); }
  }
  async function favorite(item: MusicTrack) {
    if (saving) return; setSaving(item.videoId); setError('');
    try { await save({ data: { track: item, favorite: !favorites.data?.some(f => f.videoId === item.videoId) } }); await client.invalidateQueries({ queryKey: ['music-favorites', userId] }); }
    catch { setError(ru ? 'Не удалось сохранить избранное.' : 'Nu s-au putut salva favoritele.'); }
    finally { setSaving(null); }
  }
  const shown = tab === 'favorites' ? favorites.data ?? [] : items;
  return <main className="min-h-dvh bg-background pb-8">
    <header className="sticky top-0 z-50 flex h-16 items-center gap-3 border-b border-border bg-background px-4">
      <Button variant="ghost" size="icon" asChild><Link to="/stiri" aria-label={ru ? 'Назад' : 'Înapoi'}><ArrowLeft /></Link></Button>
      <Music2 className="h-6 w-6 text-primary" /><h1 className="font-display text-xl">{ru ? 'Музыка' : 'Muzică'}</h1><span className="ml-auto text-xs text-muted-foreground">YouTube</span>
    </header>
    <div className={`px-4 ${track ? 'pt-[260px]' : 'pt-5'}`}>
      <div className="mb-4 flex gap-2 border-b border-border pb-3">
        <Button variant={tab === 'search' ? 'secondary' : 'ghost'} onClick={() => setTab('search')}><Search />{ru ? 'Поиск' : 'Caută'}</Button>
        <Button variant={tab === 'favorites' ? 'secondary' : 'ghost'} onClick={() => setTab('favorites')}><Heart />{ru ? 'Избранное' : 'Favorite'}{favorites.data?.length ? ` · ${favorites.data.length}` : ''}</Button>
      </div>
      {tab === 'search' && <form className="mb-5 flex gap-2" onSubmit={event => { event.preventDefault(); void run(); }}>
        <input aria-label={ru ? 'Поиск музыки' : 'Caută muzică'} placeholder={ru ? 'Песня, исполнитель…' : 'Piesă, artist…'} value={input} maxLength={120} onChange={event => setInput(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <Button type="submit" size="icon" className="h-11 w-11" disabled={busy || !input.trim()} aria-label={ru ? 'Искать' : 'Caută'}>{busy ? <Loader2 className="animate-spin" /> : <Search />}</Button>
      </form>}
      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      {favorites.isError && tab === 'favorites' && <p role="alert" className="text-destructive">{ru ? 'Избранное недоступно.' : 'Favoritele nu sunt disponibile.'}</p>}
      <div className="divide-y divide-border">
        {shown.map(item => { const liked = favorites.data?.some(f => f.videoId === item.videoId); return <article key={item.videoId} className="flex items-center gap-3 py-4">
          <Button variant="secondary" size="icon" className="h-12 w-12 shrink-0" aria-label={`${ru ? 'Воспроизвести' : 'Ascultă'} ${item.title}`} onClick={() => select(item)}><Play fill="currentColor" /></Button>
          <div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold leading-5">{titleText(item.title)}</h2><p className="mt-1 break-words text-xs text-muted-foreground">{titleText(item.channelTitle)}</p>{track?.videoId === item.videoId && <span className="text-xs text-primary">{ru ? 'В плеере' : 'În player'}</span>}</div>
          <Button variant="ghost" size="icon" className={liked ? 'shrink-0 text-destructive' : 'shrink-0'} aria-label={`${liked ? (ru ? 'Удалить из избранного' : 'Șterge din favorite') : (ru ? 'В избранное' : 'Adaugă la favorite')} ${item.title}`} aria-pressed={!!liked} disabled={saving !== null} onClick={() => void favorite(item)}>{saving === item.videoId ? <Loader2 className="animate-spin" /> : <Heart fill={liked ? 'currentColor' : 'none'} />}</Button>
        </article>; })}
      </div>
      {!shown.length && !busy && !error && <div className="py-12 text-center text-muted-foreground"><Music2 className="mx-auto mb-4 h-10 w-10 text-primary" /><p>{tab === 'favorites' ? (ru ? 'Пока нет избранных песен' : 'Nicio piesă favorită încă') : query ? (ru ? 'Ничего не найдено' : 'Niciun rezultat') : (ru ? 'YouTube · Музыка и видео' : 'YouTube · Muzică și videoclipuri')}</p></div>}
      {next && tab === 'search' && <Button variant="outline" className="mt-5 w-full" disabled={busy} onClick={() => void run(next)}>{busy ? <Loader2 className="animate-spin" /> : ru ? 'Больше результатов' : 'Mai multe rezultate'}</Button>}
    </div>
  </main>;
}