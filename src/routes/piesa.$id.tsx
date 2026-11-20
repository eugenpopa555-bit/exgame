import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { Play, Music2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MusicShare } from '@/components/exg/MusicShare';
import { musicCoverUrl, musicShareSearch, musicShareUrl } from '@/lib/music-share';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/piesa/$id')({
  validateSearch: musicShareSearch,
  beforeLoad: ({ params }) => { if (!/^[A-Za-z0-9_-]{11}$/.test(params.id)) throw notFound(); },
  head: ({ params, match }) => {
    const track = { videoId: params.id, title: match.search.title ?? 'Muzică', channelTitle: match.search.artist ?? '' };
    const title = `${track.title} · EX GAMING`;
    const description = `${track.channelTitle ? `${track.channelTitle} · ` : ''}Ascultă piesa în EX GAMING / Слушай песню в EX GAMING.`;
    const image = /^[A-Za-z0-9_-]{11}$/.test(params.id) ? musicCoverUrl(params.id) : null;
    return { meta: [
      { title }, { name: 'description', content: description },
      { property: 'og:title', content: title }, { property: 'og:description', content: description },
      { property: 'og:site_name', content: 'EX GAMING' }, { property: 'og:type', content: 'music.song' },
      { name: 'twitter:card', content: 'summary_large_image' },
      ...(image ? [{ property: 'og:image', content: image }, { name: 'twitter:image', content: image }, { property: 'og:url', content: musicShareUrl(track) }] : []),
    ] };
  },
  component: SharedSong,
  notFoundComponent: () => <main className="p-6 text-center">Piesa nu este disponibilă / Песня недоступна</main>,
});

function SharedSong() {
  const { id } = Route.useParams();
  const { title, artist } = Route.useSearch();
  const { lang } = useI18n(); const ru = lang === 'ru';
  const track = { videoId: id, title: title ?? (ru ? 'Музыка' : 'Muzică'), channelTitle: artist ?? '' };
  const url = musicShareUrl(track);
  return <main className="min-h-dvh bg-background px-5 py-6 text-foreground">
    <div className="mx-auto max-w-md">
      <header className="mb-6 flex items-center gap-3"><Music2 className="text-primary" /><span className="font-display text-xl">EX GAMING</span></header>
      <img src={musicCoverUrl(id)} alt={track.title} width={480} height={360} className="aspect-[4/3] w-full rounded-lg object-cover" />
      <div className="mt-5 flex items-start gap-2"><div className="min-w-0 flex-1"><h1 className="break-words text-2xl font-semibold">{track.title}</h1><p className="mt-2 break-words text-muted-foreground">{track.channelTitle}</p></div><MusicShare track={track} /></div>
      <p className="mt-4 break-all text-xs text-muted-foreground">{url}</p>
      <Button asChild className="mt-6 h-12 w-full"><Link to="/muzica" search={{ song: id, title: track.title, artist: track.channelTitle }}><Play />{ru ? 'Слушать в EX GAMING' : 'Ascultă în EX GAMING'}</Link></Button>
    </div>
  </main>;
}