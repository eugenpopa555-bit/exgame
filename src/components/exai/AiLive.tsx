import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronLeft, ChevronRight, Download, ExternalLink, Globe, Play, Share2, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { aiFilms, aiVideos, type AiFilm } from '@/lib/ex-ai';
import { aiGalleries, aiSources, type LiveFilm, type LiveImage, type LiveVideo } from '@/lib/ex-live';
import { swipeSide } from '@/lib/ex-search';
import { exaiLiveFilm, exaiLiveImages, exaiLiveStatus, exaiLiveVideos } from '@/lib/exai-live.functions';
import { AiFilms } from './AiAnswerParts';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

/* Live internet results under an EX AI answer: source cards, real photo galleries, video facts and film cards. */

/** The pages an answer was written from, as cards that open the original page. */
export function AiSources({ body, T }: { body: string; T: Words }) {
  const sources = useMemo(() => aiSources(body), [body]);
  if (!sources.length) return null;
  const label = T('Surse', 'Источники', 'Sources');
  return <div className="exlive-block" role="group" aria-label={label}>
    <span className="exlive-label"><Globe aria-hidden="true" />{label}</span>
    <div className="exlive-row">{sources.map((source) => <a key={source.url} className="exlive-source" href={source.url} target="_blank" rel="noopener noreferrer">
      <span className="exlive-dot" aria-hidden="true">{source.host.slice(0, 1).toUpperCase()}</span>
      <strong>{source.title}</strong><small>{source.host}</small>
    </a>)}</div>
  </div>;
}

function share(image: LiveImage, T: Words) {
  const done = () => toast.success(T('Linkul a fost copiat.', 'Ссылка скопирована.', 'The link was copied.'));
  const problem = () => toast.error(T('Nu am putut distribui.', 'Не удалось поделиться.', 'Sharing did not work.'));
  if (typeof navigator.share === 'function') { void navigator.share({ title: image.title, url: image.page }).catch((error: unknown) => { if (!(error instanceof DOMException && error.name === 'AbortError')) problem(); }); return; }
  if (navigator.clipboard) void navigator.clipboard.writeText(image.page).then(done, problem); else problem();
}

/** One photograph over the conversation, with its real size, its source and the next ones a swipe away. */
function PhotoViewer({ images, at, onAt, onClose, T }: { images: LiveImage[]; at: number; onAt: (to: number) => void; onClose: () => void; T: Words }) {
  const image = images[at]!;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const go = (step: number) => { setSize(null); onAt((at + step + images.length) % images.length); };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'ArrowRight') go(1); else if (event.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return <GlassOverlay big label={image.title} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}>
    <div className="exlive-stage" onPointerDown={(event) => { touch.current = { x: event.clientX, y: event.clientY, t: Date.now() }; }} onPointerUp={(event) => { const from = touch.current; touch.current = null; if (!from || images.length < 2) return; const side = swipeSide(event.clientX - from.x, event.clientY - from.y, Date.now() - from.t); if (side) go(side === 'left' ? 1 : -1); }}>
      <img key={image.url} src={image.url} alt={image.title} referrerPolicy="no-referrer" draggable={false} onLoad={(event) => setSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })} />
      {images.length > 1 && <>
        <button type="button" className="exglass-btn exlive-prev" aria-label={T('Fotografia anterioară', 'Предыдущее фото', 'Previous photo')} onClick={() => go(-1)}><ChevronLeft /></button>
        <button type="button" className="exglass-btn exlive-next" aria-label={T('Fotografia următoare', 'Следующее фото', 'Next photo')} onClick={() => go(1)}><ChevronRight /></button>
      </>}
    </div>
    <div className="exlive-photo-bar">
      <small>{[`${at + 1} / ${images.length}`, size ? `${size.w} × ${size.h} px` : null, image.host].filter(Boolean).join(' · ')}</small>
      <div className="exbook-actions">
        <a className="exglass-pill" data-main="true" href={image.page} target="_blank" rel="noopener noreferrer"><ExternalLink />{T('Deschide sursa', 'Открыть источник', 'Open the source')}</a>
        {image.free && <a className="exglass-pill" href={image.url} download target="_blank" rel="noopener noreferrer"><Download />{T('Descarcă', 'Скачать', 'Download')}</a>}
        <button type="button" className="exglass-pill" onClick={() => share(image, T)}><Share2 />{T('Distribuie', 'Поделиться', 'Share')}</button>
      </div>
      {!image.free && <em>{T('Fotografia aparține site-ului sursă; descărcarea se face de acolo, dacă el permite.', 'Фото принадлежит сайту-источнику; скачать можно там, если он разрешает.', 'The photo belongs to the source site; download it there if the site allows.')}</em>}
    </div>
  </GlassOverlay>;
}

function Gallery({ query, T }: { query: string; T: Words }) {
  const find = useServerFn(exaiLiveImages);
  const lookup = useQuery({ queryKey: ['exai-live-images', query.toLowerCase()], staleTime: Infinity, gcTime: 60 * 60_000, retry: 1, queryFn: () => find({ data: { query } }) });
  const [open, setOpen] = useState<number | null>(null);
  const [dead, setDead] = useState<string[]>([]);
  // Nine photographs load first; the rest only when asked, so a weak phone is not flooded.
  const [all, setAll] = useState(false);
  const reply = lookup.data;
  const images = useMemo(() => (reply && 'images' in reply ? reply.images.filter((image) => !dead.includes(image.url)) : []), [reply, dead]);
  if (lookup.isPending) return <div className="exlive-block" aria-busy="true"><Shimmer className="exai-thinking">{T('Se caută imaginile…', 'Ищу изображения…', 'Searching for pictures…')}</Shimmer><div className="exlive-grid">{[0, 1, 2].map((item) => <span key={item} className="exlive-tile" data-wait="true" />)}</div></div>;
  const note = lookup.isError || (reply && 'error' in reply && reply.error === 'unavailable') ? T('Căutarea de fotografii nu a răspuns. Încearcă mai târziu.', 'Поиск фото не ответил. Попробуй позже.', 'The photo search did not answer. Try again later.')
    : reply && 'error' in reply ? T('Limita de căutări de fotografii de azi a fost atinsă.', 'Лимит поиска фото на сегодня исчерпан.', "Today's photo search limit has been reached.")
      : !images.length ? T(`Nu am găsit fotografii pentru „${query}”.`, `Фото по запросу «${query}» не найдены.`, `No photos were found for “${query}”.`) : null;
  if (note) return <p className="exlive-note">{note}</p>;
  return <div className="exlive-block">
    <span className="exlive-label">{T(`Fotografii de pe internet: ${query}`, `Фото из интернета: ${query}`, `Photos from the internet: ${query}`)}</span>
    <div className="exlive-grid">{(all ? images : images.slice(0, 9)).map((image, index) => <button key={image.url} type="button" className="exlive-tile" aria-label={`${T('Deschide fotografia', 'Открыть фото', 'Open the photo')}: ${image.title}`} onClick={() => setOpen(index)}>
      <img src={image.url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setDead((old) => [...old, image.url])} /><small>{image.host}</small>
    </button>)}</div>
    {!all && images.length > 9 && <button type="button" className="exglass-pill" onClick={() => setAll(true)}>{T(`Arată toate (${images.length})`, `Показать все (${images.length})`, `Show all (${images.length})`)}</button>}
    {open !== null && images[open] && <PhotoViewer images={images} at={open} onAt={setOpen} onClose={() => setOpen(null)} T={T} />}
  </div>;
}

/** Real photographs for the searches an answer asks for with its 🖼 lines. */
export function AiGalleries({ body, T }: { body: string; T: Words }) {
  const queries = useMemo(() => aiGalleries(body), [body]);
  return <>{queries.map((query) => <Gallery key={query} query={query} T={T} />)}</>;
}

/** Title, author and length of the videos an answer shows, asked once for all of them. */
export function useVideoFacts(body: string): Record<string, LiveVideo> {
  const find = useServerFn(exaiLiveVideos);
  const ids = useMemo(() => aiVideos(body), [body]);
  return useQuery({ queryKey: ['exai-live-videos', ids.join(',')], enabled: ids.length > 0, staleTime: Infinity, gcTime: 60 * 60_000, retry: 1, queryFn: async () => (await find({ data: { ids } })).videos }).data ?? {};
}

export function VideoFacts({ id, title, facts, T }: { id: string; title: string; facts: LiveVideo | undefined; T: Words }) {
  const shown = facts?.title || (title !== id ? title : '');
  return <div className="exlive-video-facts">
    <span>{shown && <strong>{shown}</strong>}{facts && <small>{[facts.channel, facts.duration].filter(Boolean).join(' · ')}</small>}</span>
    <a className="exglass-btn" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" aria-label={T('Deschide pe YouTube', 'Открыть на YouTube', 'Open on YouTube')}><ExternalLink /></a>
  </div>;
}

const OFFER_NAME: Record<'stream' | 'free' | 'rent' | 'buy', [string, string, string]> = { stream: ['Abonament', 'Подписка', 'Subscription'], free: ['Gratuit', 'Бесплатно', 'Free'], rent: ['Închiriere', 'Аренда', 'Rent'], buy: ['Cumpărare', 'Покупка', 'Buy'] };
const filmFacts = (film: LiveFilm, T: Words) => [film.year, film.genres.slice(0, 2).join(', '), film.minutes ? T(`${film.minutes} min`, `${film.minutes} мин`, `${film.minutes} min`) : null, film.seasons ? T(`${film.seasons} sezoane`, `сезонов: ${film.seasons}`, `${film.seasons} seasons`) : null].filter(Boolean).join(' · ');

function FilmSheet({ film, T, onClose }: { film: LiveFilm; T: Words; onClose: () => void }) {
  const [playing, setPlaying] = useState(false);
  return <GlassOverlay label={film.title} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}>
    <div className="exglass-body exlive-film">
      {film.trailer ? <div className="exai-video-card">{playing
        ? <div className="exai-video"><iframe src={`https://www.youtube-nocookie.com/embed/${film.trailer}?autoplay=1&playsinline=1&rel=0`} title={T('Trailer', 'Трейлер', 'Trailer')} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
        : <button type="button" className="exai-video" onClick={() => setPlaying(true)} aria-label={T('Vezi trailerul oficial', 'Смотреть официальный трейлер', 'Watch the official trailer')}>
          <img src={film.backdrop ?? `https://i.ytimg.com/vi/${film.trailer}/hqdefault.jpg`} alt="" width={780} height={439} referrerPolicy="no-referrer" /><span className="exai-video-play" aria-hidden="true"><Play /></span>
        </button>}</div>
        : film.backdrop && <img className="exlive-backdrop" src={film.backdrop} alt="" width={780} height={439} referrerPolicy="no-referrer" />}
      <div className="exlive-film-head">
        {film.poster && <img src={film.poster} alt={T(`Afiș: ${film.title}`, `Постер: ${film.title}`, `Poster: ${film.title}`)} width={342} height={513} referrerPolicy="no-referrer" />}
        <div>
          <h2>{film.title}</h2>
          {film.original && film.original !== film.title && <small>{film.original}</small>}
          <small>{filmFacts(film, T)}</small>
          {film.rating !== null && <span className="exlive-rating"><Star aria-hidden="true" />{film.rating.toFixed(1)}<small>TMDB · {film.votes.toLocaleString()} {T('voturi', 'голосов', 'votes')}</small></span>}
        </div>
      </div>
      {film.overview && <p>{film.overview}</p>}
      {film.watch && <section>
        <h3>{T(`Unde se poate vedea legal (${film.watch.country})`, `Где смотреть легально (${film.watch.country})`, `Where to watch legally (${film.watch.country})`)}</h3>
        <div className="exlive-offers">{film.watch.offers.map((offer) => <a key={offer.name} href={film.watch!.link} target="_blank" rel="noopener noreferrer">{offer.logo && <img src={offer.logo} alt="" width={46} height={46} loading="lazy" referrerPolicy="no-referrer" />}<strong>{offer.name}</strong><small>{T(...OFFER_NAME[offer.kind])}</small></a>)}</div>
        <small className="exlive-credit">{T('Disponibilitatea vine de la JustWatch.', 'Данные о доступности — JustWatch.', 'Availability data by JustWatch.')}</small>
      </section>}
      {film.stills.length > 1 && <section><h3>{T('Fotografii din film', 'Кадры', 'Stills')}</h3><div className="exlive-strip" data-wide="true">{film.stills.map((still) => <img key={still} src={still} alt="" width={780} height={439} loading="lazy" referrerPolicy="no-referrer" />)}</div></section>}
      {film.cast.length > 0 && <section><h3>{T('Actori', 'Актёры', 'Cast')}</h3><div className="exlive-strip">{film.cast.map((person) => <figure key={`${person.name}-${person.role}`}>{person.photo ? <img src={person.photo} alt="" width={185} height={278} loading="lazy" referrerPolicy="no-referrer" /> : <span aria-hidden="true">🎭</span>}<figcaption><strong>{person.name}</strong><small>{person.role}</small></figcaption></figure>)}</div></section>}
      {film.similar.length > 0 && <section><h3>{T('Asemănătoare', 'Похожие', 'Similar')}</h3><div className="exlive-strip">{film.similar.map((other) => <figure key={`${other.title}-${other.year}`}>{other.poster ? <img src={other.poster} alt="" width={185} height={278} loading="lazy" referrerPolicy="no-referrer" /> : <span aria-hidden="true">🎬</span>}<figcaption><strong>{other.title}</strong><small>{other.year}</small></figcaption></figure>)}</div></section>}
      <a className="exlive-credit" href={film.page} target="_blank" rel="noopener noreferrer">{T('Date și imagini de la TMDB. EX AI folosește TMDB, dar nu este aprobat sau certificat de TMDB.', 'Данные и изображения — TMDB. EX AI использует TMDB, но не одобрен и не сертифицирован TMDB.', 'Data and images from TMDB. EX AI uses the TMDB API but is not endorsed or certified by TMDB.')}</a>
    </div>
  </GlassOverlay>;
}

function FilmCard({ asked, ui, T, onOpen }: { asked: AiFilm; ui: 'ro' | 'ru' | 'en'; T: Words; onOpen: (film: LiveFilm) => void }) {
  const find = useServerFn(exaiLiveFilm);
  const lookup = useQuery({ queryKey: ['exai-live-film', ui, asked.title.toLowerCase(), asked.year], staleTime: Infinity, gcTime: 60 * 60_000, retry: 1, queryFn: () => find({ data: { ...asked, lang: ui } }) });
  const reply = lookup.data;
  const film = reply && 'film' in reply ? reply.film : null;
  if (lookup.isPending) return <article className="exbook-card" data-wait="true" aria-busy="true"><span className="exbook-cover" /><div><strong>{asked.title}</strong><small>{T('Caut filmul…', 'Ищу фильм…', 'Looking for the film…')}</small></div></article>;
  if (!film) return <article className="exbook-card"><span className="exbook-cover" aria-hidden="true">🎬</span><div><strong>{asked.title}</strong><small>{asked.year}</small><p>{lookup.isError || (reply && 'error' in reply) ? T('Serviciul de filme nu a răspuns. Încearcă mai târziu.', 'Сервис фильмов не ответил. Попробуй позже.', 'The film service did not answer. Try again later.') : T('Nu am găsit filmul în baza de date.', 'Фильм не найден в базе.', 'The film was not found in the database.')}</p></div></article>;
  return <article className="exbook-card">
    <span className="exbook-cover">{film.poster ? <img src={film.poster} alt={T(`Afiș: ${film.title}`, `Постер: ${film.title}`, `Poster: ${film.title}`)} loading="lazy" width={342} height={513} referrerPolicy="no-referrer" /> : <span aria-hidden="true">🎬</span>}</span>
    <div>
      <strong>{film.title}</strong>
      <small>{filmFacts(film, T)}</small>
      {film.rating !== null && <span className="exlive-rating"><Star aria-hidden="true" />{film.rating.toFixed(1)}<small>TMDB</small></span>}
      {film.overview && <p className="line-clamp-3">{film.overview}</p>}
      <div className="exbook-actions">
        <button type="button" className="exglass-pill" data-main="true" onClick={() => onOpen(film)}>{film.trailer && <Play />}{film.trailer ? T('Trailer și detalii', 'Трейлер и детали', 'Trailer and details') : T('Detalii', 'Подробнее', 'Details')}</button>
      </div>
    </div>
  </article>;
}

/** Film cards under an answer: full real facts when the film service is on, otherwise the plain posters. */
export function AiMovies({ body, ui, T }: { body: string; ui: 'ro' | 'ru' | 'en'; T: Words }) {
  const films = useMemo(() => aiFilms(body), [body]);
  const ask = useServerFn(exaiLiveStatus);
  const status = useQuery({ queryKey: ['exai-live-status'], enabled: films.length > 0, staleTime: 10 * 60_000, retry: 1, queryFn: () => ask() });
  const [open, setOpen] = useState<LiveFilm | null>(null);
  if (!films.length || status.isPending) return null;
  if (!status.data?.films) return <AiFilms body={body} />;
  return <div className="exbook-cards">
    {films.map((film) => <FilmCard key={`${film.title}-${film.year}`} asked={film} ui={ui} T={T} onOpen={setOpen} />)}
    {open && <FilmSheet film={open} T={T} onClose={() => setOpen(null)} />}
  </div>;
}
