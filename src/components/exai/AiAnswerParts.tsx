import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Play } from 'lucide-react';
import { siDiscord, siFacebook, siGoogle, siInstagram, siTelegram, siTiktok, siTwitch, siWhatsapp, siX, siYoutube } from 'simple-icons';
import { aiActions, aiFilms, aiPlatform, aiPoster, aiPosterLookup, aiVideoTracks, aiVideos, type AiFilm } from '@/lib/ex-ai';
import freefireMark from '@/assets/freefire-mark.webp.asset.json';

/* The pieces every EX AI answer is drawn with, shared by the game chat and the EX AI accounts page. */

/** Official brand glyphs for the platforms a shortcut can open. */
const BRAND_MARKS: Record<string, string> = { instagram: siInstagram.path, youtube: siYoutube.path, tiktok: siTiktok.path, facebook: siFacebook.path, telegram: siTelegram.path, whatsapp: siWhatsapp.path, x: siX.path, discord: siDiscord.path, twitch: siTwitch.path, google: siGoogle.path };
function BrandMark({ platform, app }: { platform: string; app: boolean }) {
  const path = BRAND_MARKS[platform.toLowerCase()];
  return <span className="exai-go-mark" aria-hidden="true">{app ? <img src="/icon-192.png" alt="" width={40} height={40} /> : path ? <svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg> : platform.slice(0, 1)}</span>;
}

/** Start-card badge: the official logo of the platform the idea searches on, otherwise its own symbol. */
export function IdeaMark({ brand, icon }: { brand: string | null; icon: string }) {
  const path = brand ? BRAND_MARKS[brand] : undefined;
  return <span className="exai-idea-mark" aria-hidden="true">{brand === 'freefire' ? <img src={freefireMark.url} alt="" width={50} height={50} /> : path ? <svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg> : icon}</span>;
}

/** One recommended film with its poster, looked up once and kept; the title card stands in when no poster is found. */
function AiFilmCard({ film }: { film: AiFilm }) {
  const poster = useQuery({
    queryKey: ['ex-ai-poster', film.title, film.year],
    staleTime: Infinity, gcTime: Infinity, retry: 1,
    queryFn: async ({ signal }) => { const reply = await fetch(aiPosterLookup(film), { signal }); if (!reply.ok) throw new Error('poster'); return aiPoster(await reply.json()); },
  });
  return <a className="exai-film" href={`https://www.google.com/search?q=${encodeURIComponent(`${film.title} ${film.year}`)}`} target="_blank" rel="noopener noreferrer">
    <span className="exai-film-art" data-loading={poster.isPending || undefined}>{poster.data ? <img src={poster.data} alt="" loading="lazy" width={240} height={360} referrerPolicy="no-referrer" /> : <span aria-hidden="true">🎬</span>}</span>
    <strong>{film.title}</strong><small>{film.year}</small>
  </a>;
}

/** Posters of the films, series or anime an answer recommends, in one swipeable row. */
export function AiFilms({ body }: { body: string }) {
  const films = useMemo(() => aiFilms(body), [body]);
  if (!films.length) return null;
  return <div className="exai-films">{films.map((film) => <AiFilmCard key={`${film.title}-${film.year}`} film={film} />)}</div>;
}

/** One-tap buttons for the platform and app links an answer contains. */
export function AiShortcuts({ body, ru, apps = true }: { body: string; ru: boolean; apps?: boolean }) {
  // A video already playable in the chat gets no second button.
  const actions = useMemo(() => aiActions(body, ru).filter((action) => (action.kind === 'app' ? apps : !aiVideos(action.target).length)), [body, ru, apps]);
  if (!actions.length) return null;
  const open = ru ? 'Открыть' : 'Deschide';
  return <div className="exai-actions-row" role="group" aria-label={ru ? 'Быстрые переходы' : 'Deschidere rapidă'}>
    {actions.map((action) => {
      const inner = <><BrandMark platform={action.platform} app={action.kind === 'app'} /><span className="exai-go-text"><strong>{open} {action.kind === 'app' ? action.label : action.platform}</strong>{action.kind === 'web' && action.label && <small>{action.label}</small>}</span><ArrowUpRight aria-hidden="true" /></>;
      return action.kind === 'app'
        ? <Link key={action.target} to={action.target} className="exai-go" data-platform="app">{inner}</Link>
        : <a key={action.target} href={action.target} target="_blank" rel="noopener noreferrer" className="exai-go" data-platform={action.platform.toLowerCase()}>{inner}</a>;
    })}
  </div>;
}

/** Links inside an answer carry the real logo of the platform they open. */
function AiLink({ href, children }: { href?: string | undefined; children?: ReactNode | undefined }) {
  const safe = href && /^(https:\/\/|mailto:)/i.test(href) ? href : undefined;
  if (!safe) return <span>{children}</span>;
  const platform = aiPlatform(safe)?.toLowerCase();
  const path = platform ? BRAND_MARKS[platform] : undefined;
  return <a href={safe} target="_blank" rel="noopener noreferrer" className="exai-link" data-platform={platform}>
    {path && <span className="exai-link-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={path} fill="currentColor" /></svg></span>}{children}
  </a>;
}
export const AI_MARKDOWN = { a: AiLink };

/** YouTube videos from an answer, watched in the chat; the player loads only after a tap. */
export function AiVideos({ body, ru, extra }: { body: string; ru: boolean; extra?: (track: { videoId: string; title: string; channelTitle: string }) => ReactNode }) {
  const tracks = useMemo(() => aiVideoTracks(body), [body]);
  const [playing, setPlaying] = useState<string | null>(null);
  if (!tracks.length) return null;
  return <div className="exai-videos">
    {tracks.map((track) => <div key={track.videoId} className="exai-video-card">
      {playing === track.videoId
      ? <div className="exai-video"><iframe src={`https://www.youtube-nocookie.com/embed/${track.videoId}?autoplay=1&playsinline=1&rel=0`} title="YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
      : <button type="button" className="exai-video" onClick={() => setPlaying(track.videoId)} aria-label={ru ? 'Смотреть видео здесь' : 'Vezi videoclipul aici'}>
        <img src={`https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`} alt="" loading="lazy" width={480} height={360} />
        <span className="exai-video-play" aria-hidden="true"><Play /></span>
      </button>}
      {extra?.(track)}
    </div>)}
  </div>;
}
