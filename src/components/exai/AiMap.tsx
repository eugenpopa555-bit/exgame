/// <reference types="google.maps" />
import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Car, ExternalLink, Eye, Footprints, LocateFixed, MapPin, Navigation, Ruler } from 'lucide-react';
import { exaiTrip } from '@/lib/exai-map.functions';
import { MAP_PLACE_MAX, aiTrips, decodeLine, mapsLink, tripDistance, tripTime, type AiTrip, type TripResult } from '@/lib/ex-map';
import type { AccountUi } from '@/lib/exai-account';
import { GlassOverlay } from './GlassOverlay';
import type { Words } from './GuestAi';

/** The trips an answer names, each as a card that opens the map with the road, the distance and the time. */
export function AiTrips({ body, ui, T }: { body: string; ui: AccountUi; T: Words }) {
  const trips = useMemo(() => aiTrips(body), [body]);
  const [open, setOpen] = useState<number | null>(null);
  const shown = open === null ? null : trips[open] ?? null;
  if (!trips.length) return null;
  return <div className="exdoc-list">
    {trips.map((trip, index) => <button key={`${trip.to}-${index}`} type="button" className="exdoc-card" data-kind="map" onClick={() => setOpen(index)}>
      <span className="exdoc-mark"><MapPin aria-hidden="true" /></span>
      <span className="exdoc-text"><strong>{trip.to}</strong><small>{T('Hartă · drum, distanță și timp', 'Карта · дорога, расстояние и время', 'Map · road, distance and time')}</small></span>
      <Eye aria-hidden="true" className="exdoc-eye" />
    </button>)}
    {shown && <TripSheet key={open} trip={shown} ui={ui} T={T} onClose={() => setOpen(null)} />}
  </div>;
}

type MapsWindow = Window & { __exaiMapsReady?: () => void; gm_authFailure?: () => void };
let mapsLoading: Promise<void> | null = null;
/** Loads Google Maps once for the page; rejects when the map cannot be shown here. */
function loadMaps(lang: string): Promise<void> {
  mapsLoading ??= new Promise<void>((done, fail) => {
    const key = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY'] as string | undefined;
    const channel = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID'] as string | undefined;
    if (!key) { fail(new Error('no map key')); return; }
    const page = window as MapsWindow;
    page.__exaiMapsReady = () => done();
    page.gm_authFailure = () => window.dispatchEvent(new Event('exai-map-refused'));
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=__exaiMapsReady&language=${lang}${channel ? `&channel=${encodeURIComponent(channel)}` : ''}`;
    script.onerror = () => { mapsLoading = null; script.remove(); fail(new Error('map script failed')); };
    document.head.appendChild(script);
  });
  return mapsLoading;
}

function TripMap({ trip, ui, T }: { trip: TripResult; ui: AccountUi; T: Words }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // The start label is read when the map is drawn; a new translation function must not draw the map again.
  const startTitle = useRef('');
  startTitle.current = trip.from.label || T('Plecare', 'Старт', 'Start');
  useEffect(() => {
    let live = true;
    const overlays: (google.maps.Marker | google.maps.Polyline)[] = [];
    let instance: google.maps.Map | null = null;
    const refused = () => setFailed(true);
    window.addEventListener('exai-map-refused', refused);
    loadMaps(ui).then(() => {
      if (!live || !box.current) return;
      const map = new google.maps.Map(box.current, { center: trip.to, zoom: 10, clickableIcons: false, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, gestureHandling: 'greedy' });
      instance = map;
      const bounds = new google.maps.LatLngBounds();
      const path = trip.drive ? decodeLine(trip.drive.line).map(([lat, lng]) => ({ lat, lng })) : [];
      // Without a road between the two places the line is the straight way over the globe.
      overlays.push(new google.maps.Polyline({ map, path: path.length > 1 ? path : [trip.from, trip.to], geodesic: path.length <= 1, strokeColor: '#2563eb', strokeOpacity: path.length > 1 ? 0.9 : 0.6, strokeWeight: 5 }));
      for (const point of path.length > 1 ? path : []) bounds.extend(point);
      overlays.push(new google.maps.Marker({ map, position: trip.from, label: 'A', title: startTitle.current }));
      overlays.push(new google.maps.Marker({ map, position: trip.to, label: 'B', title: trip.to.label }));
      bounds.extend(trip.from); bounds.extend(trip.to);
      map.fitBounds(bounds, 48);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; window.removeEventListener('exai-map-refused', refused); overlays.forEach((item) => { google.maps.event.clearInstanceListeners(item); item.setMap(null); }); if (instance) google.maps.event.clearInstanceListeners(instance); };
  }, [trip, ui]);
  if (failed) return <p className="exmap-off" role="status">{T('Harta nu a putut fi încărcată aici. Distanța și timpul de mai sus sunt reale; drumul îl poți vedea în Google Maps.', 'Карту не удалось загрузить здесь. Расстояние и время выше настоящие; дорогу можно посмотреть в Google Maps.', 'The map could not be loaded here. The distance and time above are real; you can see the road in Google Maps.')}</p>;
  return <div ref={box} className="exmap-map" role="application" aria-label={T('Harta drumului', 'Карта дороги', 'Map of the road')} />;
}

type Problem = 'limit' | 'unavailable' | 'closed' | 'no-start' | 'no-end' | 'where';

function TripSheet({ trip, ui, T, onClose }: { trip: AiTrip; ui: AccountUi; T: Words; onClose: () => void }) {
  const find = useServerFn(exaiTrip);
  const [result, setResult] = useState<TripResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [start, setStart] = useState(trip.from ?? '');
  const mine = T('Locul tău', 'Твоё место', 'Your place');
  const ask = async (from: { text: string } | { lat: number; lng: number }) => {
    setBusy(true); setProblem(null);
    try {
      const reply = await find({ data: 'text' in from ? { to: trip.to, from: from.text, lang: ui } : { to: trip.to, here: from, hereLabel: mine, lang: ui } });
      if ('trip' in reply) setResult(reply.trip); else setProblem(reply.error);
    } catch { setProblem('unavailable'); } finally { setBusy(false); }
  };
  // A start named in the answer is looked up at once; otherwise the person chooses how to say where they are.
  const first = useRef(false);
  useEffect(() => { if (first.current || !trip.from) return; first.current = true; void ask({ text: trip.from }); });
  const locate = () => {
    if (busy) return;
    if (!('geolocation' in navigator)) { setProblem('where'); return; }
    setBusy(true); setProblem(null);
    navigator.geolocation.getCurrentPosition(
      (spot) => { void ask({ lat: spot.coords.latitude, lng: spot.coords.longitude }); },
      () => { setBusy(false); setProblem('where'); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };
  const units = { day: (count: number) => T(count === 1 ? 'zi' : 'zile', count === 1 ? 'день' : 'дн.', count === 1 ? 'day' : 'days'), hour: T('h', 'ч', 'h'), minute: T('min', 'мин', 'min') };
  const words: Record<Problem, string> = {
    limit: T('Ai căutat destule drumuri azi. Încearcă mâine.', 'Сегодня уже найдено достаточно маршрутов. Попробуй завтра.', 'You have looked up enough trips today. Try again tomorrow.'),
    unavailable: T('Harta nu răspunde acum. Încearcă din nou puțin mai târziu.', 'Карта сейчас не отвечает. Попробуй чуть позже.', 'The map is not answering now. Try again a little later.'),
    closed: T('Conectează-te din nou și deschide harta încă o dată.', 'Войди снова и открой карту ещё раз.', 'Sign in again and open the map once more.'),
    'no-start': T('Nu am găsit locul de plecare. Scrie-l mai exact, cu oraș și țară.', 'Место отправления не найдено. Напиши точнее, с городом и страной.', 'The starting place was not found. Write it more exactly, with city and country.'),
    'no-end': T('Nu am găsit destinația pe hartă.', 'Место назначения не найдено на карте.', 'The destination was not found on the map.'),
    where: T('Nu am putut afla unde ești. Scrie mai jos de unde pleci.', 'Не удалось узнать, где ты. Напиши ниже, откуда едешь.', 'Your place could not be found. Write below where you start from.'),
  };
  return <GlassOverlay label={trip.to} closeLabel={T('Înapoi', 'Назад', 'Back')} onClose={onClose}>
    <div className="exglass-body exmap">
      {!result && <div className="exmap-start">
        <h2>{T('De unde pleci?', 'Откуда ты едешь?', 'Where do you start from?')}</h2>
        <button type="button" className="exglass-pill exfb-main" disabled={busy} onClick={locate}><LocateFixed aria-hidden="true" />{T('Folosește locul unde sunt', 'Использовать моё место', 'Use where I am')}</button>
        <form className="exmap-form" onSubmit={(event) => { event.preventDefault(); const text = start.trim(); if (text.length >= 2 && !busy) void ask({ text }); }}>
          <input className="exmap-field" value={start} maxLength={MAP_PLACE_MAX} placeholder={T('sau scrie orașul ori adresa', 'или напиши город либо адрес', 'or write the city or address')} aria-label={T('Locul de plecare', 'Место отправления', 'Starting place')} onChange={(event) => setStart(event.currentTarget.value)} />
          <button type="submit" className="exfb-send" disabled={busy || start.trim().length < 2} aria-label={T('Arată drumul', 'Показать дорогу', 'Show the road')}><Navigation aria-hidden="true" /></button>
        </form>
        {busy && <p className="exmap-wait" role="status">{T('Caut drumul…', 'Ищу дорогу…', 'Finding the road…')}</p>}
        {problem && <p className="exmap-problem" role="alert">{words[problem]}</p>}
        <p className="exfb-note">{T('Locul tău este trimis la Google Maps doar ca să calculeze acest drum și nu se păstrează.', 'Твоё место отправляется в Google Maps только чтобы рассчитать эту дорогу и не сохраняется.', 'Your place is sent to Google Maps only to work out this trip and is not kept.')}</p>
      </div>}
      {result && <>
        <div className="exmap-facts">
          {result.drive ? <>
            <span><Ruler aria-hidden="true" /><b>{tripDistance(result.drive.meters)}</b><small>{T('pe drum', 'по дороге', 'by road')}</small></span>
            <span><Car aria-hidden="true" /><b>{tripTime(result.drive.seconds, units)}</b><small>{T('cu mașina · estimat', 'на машине · примерно', 'by car · estimated')}</small></span>
          </> : <span><Ruler aria-hidden="true" /><b>{tripDistance(result.straight)}</b><small>{T('în linie dreaptă', 'по прямой', 'in a straight line')}</small></span>}
          {result.walkSeconds !== null && <span><Footprints aria-hidden="true" /><b>{tripTime(result.walkSeconds, units)}</b><small>{T('pe jos', 'пешком', 'on foot')}</small></span>}
        </div>
        {!result.drive && <p className="exfb-note">{T('Google Maps nu a găsit un drum cu mașina. Arăt distanța în linie dreaptă, nu distanța de parcurs.', 'Google Maps не нашёл дорогу на машине. Показано расстояние по прямой, а не длина пути.', 'Google Maps found no driving route. This is the straight-line distance, not the travel distance.')}</p>}
        <ol className="exmap-ends"><li><b>A</b><span>{result.from.label || mine}</span></li><li><b>B</b><span>{result.to.label}</span></li></ol>
        <TripMap trip={result} ui={ui} T={T} />
      </>}
    </div>
    {result && <footer className="exdoc-bar">
      <button type="button" className="exglass-pill" onClick={() => { setResult(null); setProblem(null); }}>{T('Alt loc de plecare', 'Другое место старта', 'Another start')}</button>
      <a className="exglass-pill exfb-main" href={mapsLink(result.from, result.to)} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />{T('Deschide în Google Maps', 'Открыть в Google Maps', 'Open in Google Maps')}</a>
    </footer>}
  </GlassOverlay>;
}
