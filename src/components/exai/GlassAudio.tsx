import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import { clock } from '@/lib/ex-books';
import type { Words } from './GuestAi';

export type GlassTrack = { title: string; url: string; seconds: number };
const RATES = [0.75, 1, 1.25, 1.5, 2];
const BARS = Array.from({ length: 28 }, (_, index) => index);

/** The audio player of EX AI results: real recordings only, with seek, speed, volume and download. */
export function GlassAudio({ tracks, cover, credit, T }: { tracks: GlassTrack[]; cover: string | null; credit: { label: string; url: string }; T: Words }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(false);
  const track = tracks[index];
  useEffect(() => { const el = audio.current; if (el) { el.playbackRate = rate; el.volume = volume; } }, [rate, volume, index]);
  useEffect(() => { setTime(0); setLength(0); setFailed(false); const el = audio.current; if (el && wanted.current) void el.play().catch(() => setPlaying(false)); }, [index]);
  if (!track) return null;
  const toggle = () => { const el = audio.current; if (!el) return; if (el.paused) { wanted.current = true; void el.play().catch(() => setFailed(true)); } else { wanted.current = false; el.pause(); } };
  const go = (to: number) => { if (to >= 0 && to < tracks.length) setIndex(to); };
  const total = length || track.seconds;
  return <div className="exaudio">
    <audio ref={audio} src={track.url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setLength(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)} onEnded={() => { if (index < tracks.length - 1) setIndex(index + 1); else wanted.current = false; }} onError={() => { setFailed(true); setPlaying(false); }} />
    <div className="exaudio-now">
      {cover && <img src={cover} alt="" width={96} height={144} referrerPolicy="no-referrer" />}
      <div><strong>{track.title}</strong><small>{index + 1} / {tracks.length}</small>
        <div className="exaudio-wave" data-playing={playing} aria-hidden="true">{BARS.map((bar) => <span key={bar} style={{ animationDelay: `${(bar * 137) % 900}ms` }} />)}</div>
      </div>
    </div>
    {failed && <p className="exglass-note" role="alert">{T('Înregistrarea nu a pornit. Încearcă din nou sau alege altă parte.', 'Запись не запустилась. Попробуй ещё раз или выбери другую часть.', 'The recording did not start. Try again or pick another part.')}</p>}
    <div className="exaudio-seek"><span>{clock(time)}</span><input type="range" min={0} max={Math.max(1, total)} step={1} value={Math.min(time, total)} aria-label={T('Poziție', 'Позиция', 'Position')} onChange={(e) => { const el = audio.current; if (el) { el.currentTime = Number(e.currentTarget.value); setTime(el.currentTime); } }} /><span>{clock(total)}</span></div>
    <div className="exaudio-keys">
      <button type="button" className="exglass-btn" aria-label={T('Partea dinainte', 'Предыдущая часть', 'Previous part')} disabled={index === 0} onClick={() => go(index - 1)}><SkipBack /></button>
      <button type="button" className="exglass-btn exaudio-play" aria-label={playing ? T('Pauză', 'Пауза', 'Pause') : T('Redă', 'Слушать', 'Play')} onClick={toggle}>{playing ? <Pause /> : <Play />}</button>
      <button type="button" className="exglass-btn" aria-label={T('Partea următoare', 'Следующая часть', 'Next part')} disabled={index >= tracks.length - 1} onClick={() => go(index + 1)}><SkipForward /></button>
      <button type="button" className="exglass-pill" aria-label={T('Viteză', 'Скорость', 'Speed')} onClick={() => setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length] ?? 1)}>{rate}×</button>
      <a className="exglass-btn" href={track.url} download target="_blank" rel="noopener noreferrer" aria-label={T('Descarcă partea aceasta', 'Скачать эту часть', 'Download this part')}><Download /></a>
    </div>
    <label className="exaudio-volume"><Volume2 aria-hidden="true" /><input type="range" min={0} max={1} step={0.05} value={volume} aria-label={T('Volum', 'Громкость', 'Volume')} onChange={(e) => setVolume(Number(e.currentTarget.value))} /></label>
    <ol className="exaudio-list">{tracks.map((item, at) => <li key={item.url}><button type="button" aria-current={at === index} onClick={() => { wanted.current = true; if (at === index) toggle(); else setIndex(at); }}><span>{item.title}</span><small>{item.seconds ? clock(item.seconds) : ''}</small></button></li>)}</ol>
    <a className="exglass-credit" href={credit.url} target="_blank" rel="noopener noreferrer">{credit.label}</a>
  </div>;
}
