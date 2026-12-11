import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowLeft, ChevronsUp, Download, ExternalLink, Mic, Play, Plus, ScanLine, Search, Sparkles, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { siInstagram, siTelegram, siTiktok, siWhatsapp, siYoutube } from 'simple-icons';
import { supabase } from '@/integrations/supabase/client';
import { exSearch } from '@/lib/ex-search.functions';
import { SEARCH_IDEAS, SEARCH_QUERY_MAX, SEARCH_SHORTCUTS_MAX, searchQuery, shortcutLink, type SearchKind } from '@/lib/ex-search';
import { saveAiPicture } from '@/lib/ex-ai-save';
import type { VoicePhoto } from '@/lib/ex-ai-voice-search';
import logo from '@/assets/ex-search-logo.webp.asset.json';
import scene from '@/assets/ex-search-scene.jpg.asset.json';
import { useSideSwipe } from './use-side-swipe';

const SITES = [
  { name: 'YouTube', url: 'https://www.youtube.com/', path: siYoutube.path, brand: 'youtube' },
  { name: 'TikTok', url: 'https://www.tiktok.com/', path: siTiktok.path, brand: 'tiktok' },
  { name: 'Telegram', url: 'https://web.telegram.org/', path: siTelegram.path, brand: 'telegram' },
  { name: 'Instagram', url: 'https://www.instagram.com/', path: siInstagram.path, brand: 'instagram' },
  { name: 'WhatsApp', url: 'https://www.whatsapp.com/', path: siWhatsapp.path, brand: 'whatsapp' },
] as const;

type Listener = { lang: string; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start(): void; stop(): void };
/** The phone's own speech recognition, where the browser has one. */
function listener(): Listener | null {
  const scope = window as unknown as Record<string, unknown>;
  const Make = scope['SpeechRecognition'] ?? scope['webkitSpeechRecognition'];
  try { return typeof Make === 'function' ? new (Make as new () => Listener)() : null; } catch { return null; }
}

function Results({ query, kind, ru, onPhoto }: { query: string; kind: SearchKind; ru: boolean; onPhoto: (photo: VoicePhoto) => void }) {
  const run = useServerFn(exSearch);
  const [playing, setPlaying] = useState<string | null>(null);
  const found = useQuery({ queryKey: ['ex-search', kind, query, ru], staleTime: 10 * 60_000, retry: false, queryFn: () => run({ data: { query, kind, ru } }) });
  // The first photographs lead the page results, as a search engine does.
  const strip = useQuery({ queryKey: ['ex-search', 'images', query, ru], staleTime: 10 * 60_000, retry: false, enabled: kind === 'web', queryFn: () => run({ data: { query, kind: 'images', ru } }) });
  if (found.isPending) return <ul className="exsearch-wait" aria-label={ru ? 'Идёт поиск…' : 'Se caută…'}>{[0, 1, 2, 3].map((n) => <li key={n} />)}</ul>;
  const data = found.data;
  if (!data || 'error' in data) return <p className="exsearch-note" role="status">{data && 'error' in data && data.error === 'limit' ? (ru ? 'На сегодня лимит поисков исчерпан. Попробуй завтра.' : 'Ai atins limita de căutări pentru azi. Încearcă mâine.') : (ru ? 'Поиск сейчас недоступен. Попробуй ещё раз.' : 'Căutarea nu este disponibilă acum. Încearcă din nou.')}</p>;
  const none = <p className="exsearch-note" role="status">{ru ? 'Ничего не найдено. Попробуй другие слова.' : 'Nu am găsit nimic. Încearcă alte cuvinte.'}</p>;
  if (data.kind === 'images') return data.photos.length ? <div className="exsearch-photos">{data.photos.map((photo) => <button key={photo.url} type="button" onClick={() => onPhoto(photo)} aria-label={photo.title || (ru ? 'Открыть фото' : 'Deschide poza')}><img src={photo.url} alt={photo.title} loading="lazy" referrerPolicy="no-referrer" /></button>)}</div> : none;
  if (data.kind === 'videos') return data.tracks.length ? <ul className="exsearch-videos">{data.tracks.map((track) => <li key={track.videoId}>
    {playing === track.videoId
      ? <div className="exsearch-video"><iframe src={`https://www.youtube-nocookie.com/embed/${track.videoId}?autoplay=1&playsinline=1&rel=0`} title={track.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
      : <button type="button" className="exsearch-video" onClick={() => setPlaying(track.videoId)} aria-label={ru ? `Смотреть: ${track.title}` : `Vezi: ${track.title}`}><img src={`https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg`} alt="" loading="lazy" width={480} height={360} /><span aria-hidden="true"><Play /></span></button>}
    <strong>{track.title}</strong>{track.channelTitle && <small>{track.channelTitle}</small>}
  </li>)}</ul> : none;
  const photos = strip.data && 'kind' in strip.data && strip.data.kind === 'images' ? strip.data.photos.slice(0, 6) : [];
  return <>
    {photos.length > 0 && <div className="exsearch-strip">{photos.map((photo) => <button key={photo.url} type="button" onClick={() => onPhoto(photo)} aria-label={photo.title || (ru ? 'Открыть фото' : 'Deschide poza')}><img src={photo.url} alt={photo.title} loading="lazy" referrerPolicy="no-referrer" /></button>)}</div>}
    {data.source === 'encyclopedia' && data.results.length > 0 && <p className="exsearch-source">{ru ? 'Результаты из энциклопедии' : 'Rezultate din enciclopedie'}</p>}
    {data.results.length ? <ul className="exsearch-pages">{data.results.map((page) => <li key={page.url}><a href={page.url} target="_blank" rel="noopener noreferrer">
      <span className="exsearch-host"><i aria-hidden="true">{page.host.slice(0, 1).toUpperCase()}</i>{page.host}{page.date && <time dateTime={page.date}>{page.date}</time>}</span>
      <strong>{page.title}</strong>{page.snippet && <span className="exsearch-snippet">{page.snippet}</span>}
    </a></li>)}</ul> : none}
  </>;
}

/** EX Search: the search page that opens over EX AI with a swipe to the left. */
export function ExSearch({ userId, ru, onClose, onAsk, onScan }: { userId: string; ru: boolean; onClose: () => void; onAsk: (query: string) => void; onScan: (files: File[]) => void }) {
  const cache = useQueryClient();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind>('web');
  const [ideas, setIdeas] = useState(false);
  const [adding, setAdding] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [photo, setPhoto] = useState<VoicePhoto | null>(null);
  const [site, setSite] = useState({ title: '', url: '' });
  const ear = useRef<Listener | null>(null);
  const scan = useRef<HTMLInputElement>(null);
  const swipe = useSideSwipe((side) => { if (side === 'right' && !photo && !adding) { if (query) setQuery(''); else onClose(); } });

  const shortcutsKey = ['ex-search-shortcuts', userId] as const;
  const shortcuts = useQuery({ queryKey: shortcutsKey, queryFn: async () => { const { data, error } = await supabase.from('search_shortcuts').select('id, title, url').order('created_at'); if (error) throw error; return data; } });
  useEffect(() => () => ear.current?.stop(), []);

  const search = (value: string) => { const next = searchQuery(value); if (!next) return; setText(next); setQuery(next); setKind('web'); setIdeas(false); };
  const submit = (event: FormEvent) => { event.preventDefault(); search(text); (document.activeElement as HTMLElement | null)?.blur(); };
  const listen = () => {
    if (hearing) { ear.current?.stop(); return; }
    const heard = listener();
    if (!heard) { toast.error(ru ? 'Голосовой поиск недоступен на этом телефоне.' : 'Căutarea vocală nu este disponibilă pe acest telefon.'); return; }
    heard.lang = ru ? 'ru-RU' : 'ro-RO'; heard.interimResults = false;
    heard.onresult = (event) => { const said = event.results[0]?.[0]?.transcript ?? ''; if (said) search(said); };
    heard.onend = () => { setHearing(false); ear.current = null; };
    heard.onerror = () => { setHearing(false); ear.current = null; };
    ear.current = heard; setHearing(true);
    try { heard.start(); } catch { setHearing(false); ear.current = null; }
  };
  const addSite = async (event: FormEvent) => {
    event.preventDefault();
    const url = shortcutLink(site.url); const title = site.title.trim().slice(0, 24);
    if (!url || !title) { toast.error(ru ? 'Укажи название и адрес сайта, например youtube.com.' : 'Scrie un nume și adresa site-ului, de exemplu youtube.com.'); return; }
    const { error } = await supabase.from('search_shortcuts').insert({ title, url });
    if (error) { toast.error(error.message.includes('search_shortcut_limit') ? (ru ? `Можно добавить не больше ${SEARCH_SHORTCUTS_MAX} ярлыков.` : `Poți adăuga cel mult ${SEARCH_SHORTCUTS_MAX} scurtături.`) : (ru ? 'Ярлык не сохранился.' : 'Scurtătura nu s-a salvat.')); return; }
    setSite({ title: '', url: '' });
    await cache.invalidateQueries({ queryKey: shortcutsKey });
  };
  const removeSite = async (id: string) => {
    const { error } = await supabase.from('search_shortcuts').delete().eq('id', id);
    if (error) toast.error(ru ? 'Ярлык не удалился.' : 'Scurtătura nu s-a șters.');
    await cache.invalidateQueries({ queryKey: shortcutsKey });
  };

  const field = <form className="exsearch-field" role="search" onSubmit={submit} data-hearing={hearing || undefined}>
    <Search aria-hidden="true" />
    <input type="search" enterKeyHint="search" value={text} maxLength={SEARCH_QUERY_MAX} placeholder={hearing ? (ru ? 'Говори…' : 'Vorbește…') : (ru ? 'Искать в EX…' : 'Caută pe EX…')} aria-label={ru ? 'Поиск в EX Search' : 'Caută în EX Search'} onChange={(e) => setText(e.currentTarget.value)} />
    {text && <button type="button" aria-label={ru ? 'Очистить' : 'Șterge textul'} onClick={() => setText('')}><X /></button>}
    <button type="button" aria-label={ru ? 'Голосовой поиск' : 'Căutare vocală'} aria-pressed={hearing} onClick={listen}><Mic /></button>
    <button type="button" aria-label={ru ? 'Поиск по фото через EX AI' : 'Caută după o poză cu EX AI'} onClick={() => scan.current?.click()}><ScanLine /></button>
    <input ref={scan} hidden type="file" accept="image/*" onChange={(e) => { const list = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; if (list.length) onScan(list); }} />
  </form>;
  const tabs: [SearchKind, string][] = [['web', ru ? 'Все' : 'Toate'], ['images', ru ? 'Картинки' : 'Imagini'], ['videos', ru ? 'Видео' : 'Video']];

  return <section className="exsearch" data-results={query ? true : undefined} aria-label="EX Search" {...swipe}>
    <img className="exsearch-scene" src={scene.url} alt="" aria-hidden="true" />
    <header className="exsearch-top">
      <button type="button" className="exsearch-round" aria-label={query ? (ru ? 'Назад к поиску' : 'Înapoi la căutare') : (ru ? 'Назад в EX AI' : 'Înapoi la EX AI')} onClick={() => (query ? setQuery('') : onClose())}><ArrowLeft /></button>
      {query && <img className="exsearch-logo-small" src={logo.url} alt="EX Search" width={960} height={323} />}
    </header>
    {query ? <>
      <div className="exsearch-bar">{field}
        <div className="exsearch-tabs" role="tablist">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={kind === id} onClick={() => setKind(id)}>{label}</button>)}</div>
      </div>
      <div className="exsearch-list">
        {kind === 'web' && <button type="button" className="exsearch-ask" onClick={() => onAsk(query)}><Sparkles aria-hidden="true" /><span>{ru ? 'Спросить EX AI об этом' : 'Întreabă EX AI despre asta'}</span></button>}
        <Results key={`${kind}:${query}`} query={query} kind={kind} ru={ru} onPhoto={setPhoto} />
        <a className="exsearch-google" href={`https://www.google.com/search?q=${encodeURIComponent(query)}${kind === 'images' ? '&tbm=isch' : kind === 'videos' ? '&tbm=vid' : ''}`} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />{ru ? 'Открыть этот поиск в Google' : 'Deschide căutarea și în Google'}</a>
      </div>
    </> : <div className="exsearch-home">
      <img className="exsearch-logo" src={logo.url} alt="EX Search" width={960} height={323} />
      {field}
      <ul className="exsearch-sites">
        {SITES.map((item) => <li key={item.name}><a href={item.url} target="_blank" rel="noopener noreferrer" data-brand={item.brand}><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.path} fill="currentColor" /></svg></span>{item.name}</a></li>)}
        {shortcuts.data?.map((item) => <li key={item.id}><a href={item.url} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">{item.title.slice(0, 1).toUpperCase()}</span>{item.title}</a></li>)}
        <li><button type="button" onClick={() => setAdding(true)}><span><Plus aria-hidden="true" /></span>{ru ? 'Добавить' : 'Adaugă'}</button></li>
      </ul>
      {ideas && <ul className="exsearch-ideas">{(SEARCH_IDEAS[ru ? 1 : 0]).map((idea) => <li key={idea}><button type="button" onClick={() => search(idea)}><Search aria-hidden="true" />{idea}</button></li>)}</ul>}
      <button type="button" className="exsearch-handle" data-open={ideas || undefined} aria-expanded={ideas} aria-label={ru ? 'Идеи для поиска' : 'Idei de căutare'} onClick={() => setIdeas((value) => !value)}><ChevronsUp /></button>
    </div>}

    {adding && <div className="exsearch-sheet" role="dialog" aria-modal="true" aria-label={ru ? 'Мои ярлыки' : 'Scurtăturile mele'}>
      <button type="button" className="exsearch-shade" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => setAdding(false)} />
      <form onSubmit={(event) => void addSite(event)}>
        <h2>{ru ? 'Добавить ярлык' : 'Adaugă o scurtătură'}</h2>
        <input value={site.title} maxLength={24} placeholder={ru ? 'Название' : 'Nume'} aria-label={ru ? 'Название ярлыка' : 'Numele scurtăturii'} onChange={(e) => setSite({ ...site, title: e.currentTarget.value })} />
        <input value={site.url} maxLength={300} inputMode="url" autoCapitalize="none" placeholder={ru ? 'Адрес сайта (например, site.com)' : 'Adresa site-ului (de exemplu site.com)'} aria-label={ru ? 'Адрес сайта' : 'Adresa site-ului'} onChange={(e) => setSite({ ...site, url: e.currentTarget.value })} />
        <button type="submit" className="exsearch-save">{ru ? 'Сохранить' : 'Salvează'}</button>
        {!!shortcuts.data?.length && <ul>{shortcuts.data.map((item) => <li key={item.id}><span>{item.title}</span><button type="button" aria-label={ru ? `Удалить ${item.title}` : `Șterge ${item.title}`} onClick={() => void removeSite(item.id)}><Trash2 /></button></li>)}</ul>}
      </form>
    </div>}
    {photo && <div className="exsearch-viewer" role="dialog" aria-modal="true" aria-label={photo.title || (ru ? 'Фото' : 'Poză')} onClick={() => setPhoto(null)}>
      <img src={photo.url} alt={photo.title} referrerPolicy="no-referrer" onClick={(e) => e.stopPropagation()} />
      <div onClick={(e) => e.stopPropagation()}>
        {photo.page && <a className="exsearch-round" href={photo.page} target="_blank" rel="noopener noreferrer" aria-label={ru ? 'Открыть источник' : 'Deschide sursa'}><ExternalLink /></a>}
        <button type="button" className="exsearch-round" aria-label={ru ? 'Сохранить фото' : 'Salvează poza'} onClick={() => void saveAiPicture(photo.url)}><Download /></button>
        <button type="button" className="exsearch-round" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => setPhoto(null)}><X /></button>
      </div>
    </div>}
  </section>;
}
