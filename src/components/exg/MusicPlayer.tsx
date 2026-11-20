import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, X, Heart, SkipBack, SkipForward, Shuffle, Repeat, Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { adjacentMusicTrack, disposeMusicPlayer, mayPlayYouTube, musicOrientationLock, recommendedMusic, type MusicTrack } from '@/lib/music';
import { useVoiceCalls } from './VoiceCalls';
import { MusicShare } from './MusicShare';

type Player = { loadVideoById: (id: string) => void; playVideo: () => void; pauseVideo: () => void; destroy: () => void; getCurrentTime: () => number; getDuration: () => number; seekTo: (seconds: number, allowSeekAhead: boolean) => void };
type YouTubeApi = { Player: new (element: HTMLElement, options: { width: string; height: string; videoId: string; playerVars: Record<string, string | number>; events: { onReady: () => void; onStateChange: (event: { data: number }) => void; onError: () => void } }) => Player };
declare global { interface Window { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void } }
const Context = createContext<{ track: MusicTrack | null; select: (track: MusicTrack | null) => void }>({ track: null, select: () => {} });
export const useMusic = () => useContext(Context);
function loadApi(): Promise<YouTubeApi> {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) { resolve(window.YT); return; }
    const timer = window.setTimeout(() => reject(new Error('YouTube unavailable')), 15000);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { previous?.(); window.clearTimeout(timer); if (window.YT) resolve(window.YT); };
    if (!document.getElementById('ex-youtube-api')) {
      const script = document.createElement('script'); script.id = 'ex-youtube-api'; script.src = 'https://www.youtube.com/iframe_api'; script.onerror = () => { window.clearTimeout(timer); script.remove(); reject(new Error('YouTube unavailable')); }; document.head.appendChild(script);
    }
  });
}
export function MusicProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const [track, select] = useState<MusicTrack | null>(null);
  useEffect(() => { select(null); }, [userId]);
  return <Context.Provider value={{ track, select }}>{children}</Context.Provider>;
}
export function MusicVideo({ queue = [], liked = false, saving = false, onFavorite }: { queue?: MusicTrack[]; liked?: boolean; saving?: boolean; onFavorite?: (item: MusicTrack) => void }) {
  const { track, select } = useMusic();
  const { userId } = useAuth(); const { busy: callActive } = useVoiceCalls();
  const { lang } = useI18n(); const ru = lang === 'ru';
  const [playing, setPlaying] = useState(false); const [error, setError] = useState(false); const [ready, setReady] = useState(false);
  const container = useRef<HTMLDivElement>(null); const player = useRef<Player | null>(null);
  const current = useRef(track); current.current = track;
  const [elapsed, setElapsed] = useState(0); const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false); const [repeat, setRepeat] = useState(false);
  const controls = useRef({ queue, shuffle, repeat }); controls.current = { queue, shuffle, repeat };
  function step(direction: number) {
    if (!current.current) return;
    const { queue: songs, shuffle: random } = controls.current;
    const next = adjacentMusicTrack(songs, current.current.videoId, random && songs.length > 1 ? 1 + Math.floor(Math.random() * (songs.length - 1)) : direction);
    if (next) select(next);
  }
  const advance = useRef(step); advance.current = step;
  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => { try { setElapsed(player.current?.getCurrentTime() ?? 0); setDuration(player.current?.getDuration() ?? 0); } catch { /* Loading player. */ } }, 500);
    return () => window.clearInterval(timer);
  }, [ready]);
  const selected = !!track;
  useEffect(() => {
    if (!selected) return;
    const playerHost = container.current;
    let disposed = false; setError(false); setReady(false); setPlaying(false);
    void loadApi().then(api => {
      if (disposed || !container.current || !current.current) return;
      const host = document.createElement('div'); container.current.replaceChildren(host);
      player.current = new api.Player(host, {
        width: '100%', height: '100%', videoId: current.current.videoId,
        playerVars: { autoplay: 0, playsinline: 1, controls: 1, origin: window.location.origin },
        events: {
          onReady: () => { if (!disposed) setReady(true); },
          onStateChange: event => { if (!disposed) { setPlaying(event.data === 1); if (event.data === 0) { if (controls.current.repeat) { player.current?.seekTo(0, true); player.current?.playVideo(); } else advance.current(1); } } },
          onError: () => { if (!disposed) { setError(true); setPlaying(false); } },
        },
      });
    }).catch(() => { if (!disposed) setError(true); });
    return () => {
      disposed = true;
      const previous = player.current; player.current = null;
      disposeMusicPlayer(previous, playerHost);
    };
  }, [selected]);
  const loadedId = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !track) { loadedId.current = track?.videoId ?? null; return; }
    if (loadedId.current !== track.videoId) { setError(false); player.current?.loadVideoById(track.videoId); }
    loadedId.current = track.videoId;
  }, [track?.videoId, ready]);
  useEffect(() => {
    const enforce = () => {
      const box = container.current?.getBoundingClientRect();
      const target = box ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) : null;
      const visible = document.visibilityState === 'visible' && !!target && !!container.current?.contains(target);
      if (!mayPlayYouTube(visible, userId, '/muzica', callActive)) {
        try { player.current?.pauseVideo(); } catch { /* A loading/detached player cannot block navigation. */ }
      }
    };
    enforce(); document.addEventListener('visibilitychange', enforce);
    const timer = window.setInterval(enforce, 500);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', enforce); };
  }, [userId, ready, callActive]);
  // Headphone/headset buttons route through media session actions; switching output must never pause the song.
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session) return;
    const ignore = () => {};
    try {
      session.setActionHandler('pause', ignore);
      session.setActionHandler('stop', ignore);
      session.setActionHandler('play', () => { try { player.current?.playVideo(); } catch { /* Loading player. */ } });
      session.setActionHandler('previoustrack', () => advance.current(-1));
      session.setActionHandler('nexttrack', () => advance.current(1));
    } catch { /* Browsers without full media-session actions keep their own behavior. */ }
    return () => {
      try { for (const action of ['pause', 'stop', 'play', 'previoustrack', 'nexttrack'] as const) session.setActionHandler(action, null); } catch { /* Ignore. */ }
    };
  }, []);
  useEffect(() => {
    const orientation = screen.orientation as ScreenOrientation & { lock?: (value: string) => Promise<void>; unlock?: () => void };
    let released = false;
    const apply = async () => {
      const mode = musicOrientationLock(document.fullscreenElement, container.current);
      try {
        if (mode === 'portrait') await orientation.lock?.('portrait');
        else orientation.unlock?.();
      } catch { /* Browsers that refuse orientation changes keep their own behavior. */ }
      if (released && mode === 'portrait') { try { orientation.unlock?.(); } catch { /* Ignore. */ } }
    };
    void apply();
    document.addEventListener('fullscreenchange', apply);
    return () => {
      released = true;
      document.removeEventListener('fullscreenchange', apply);
      try { orientation.unlock?.(); } catch { /* Leaving the page must never trap rotation. */ }
    };
  }, []);
  const preview = track ?? recommendedMusic[0];
  const time = (value: number) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
  if (!preview) return null;
  return <section aria-label={ru ? 'Плеер YouTube' : 'Player YouTube'} className="mb-6 overflow-hidden border-b border-border bg-background">
    {track ? <div ref={container} className="h-[max(200px,56.25vw)] max-h-[252px] w-full [&_iframe]:h-full [&_iframe]:w-full" /> : <Button variant="ghost" className="relative h-auto w-full rounded-none p-0 hover:bg-card" aria-label={`${ru ? 'Воспроизвести' : 'Ascultă'} ${preview.title}`} onClick={() => select(preview)}>
      <img src={`https://i.ytimg.com/vi/${preview.videoId}/hqdefault.jpg`} alt={preview.title} className="aspect-video w-full object-cover" />
      <span className="absolute grid h-16 w-16 place-items-center rounded-full border-2 border-foreground bg-background/80 text-foreground shadow-glow"><Play className="h-8 w-8" fill="currentColor" /></span>
    </Button>}
    <div className="flex min-h-16 items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold">{preview.title}</h2><p className="text-xs text-muted-foreground">{preview.channelTitle}</p></div>
      {track && <Button variant="ghost" size="icon" aria-label={ru ? 'Во весь экран' : 'Ecran mare'} onClick={() => { const box = container.current; if (!box) return; try { if (document.fullscreenElement) void document.exitFullscreen(); else void box.requestFullscreen(); } catch { /* Fullscreen refusals keep the inline player. */ } }}><Maximize2 /></Button>}
      {track && <Button variant="ghost" size="icon" aria-label={ru ? 'Закрыть плеер' : 'Închide playerul'} onClick={() => select(null)}><X /></Button>}
    </div>
    {error && <p role="alert" className="px-3 pb-3 text-sm text-destructive">{ru ? 'Видео недоступно. Выберите другое.' : 'Videoul nu este disponibil. Alege altul.'}</p>}
    {track && <footer className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] [@media(max-height:550px)]:static">
      <div className="mx-auto max-w-xl">
        <div className="mb-2 flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{track.title}</p><p className="truncate text-xs text-muted-foreground">{track.channelTitle}</p></div><Button variant="ghost" size="icon" disabled={saving} aria-label={liked ? (ru ? 'Удалить из избранного' : 'Șterge piesa din favorite') : (ru ? 'В избранное' : 'Adaugă piesa la favorite')} aria-pressed={liked} className={liked ? 'text-destructive' : ''} onClick={() => onFavorite?.(track)}><Heart fill={liked ? 'currentColor' : 'none'} /></Button><MusicShare track={track} /></div>
        <input type="range" min={0} max={duration || 1} step={1} value={Math.min(elapsed, duration || 1)} disabled={!ready || !duration} aria-label={ru ? 'Позиция воспроизведения' : 'Poziția redării'} className="w-full accent-foreground" onChange={event => { const value = Number(event.target.value); player.current?.seekTo(value, true); setElapsed(value); }} />
        <div className="flex justify-between text-xs text-muted-foreground"><span>{time(elapsed)}</span><span>{time(duration)}</span></div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" aria-label={ru ? 'Перемешать' : 'Redare aleatorie'} aria-pressed={shuffle} className={shuffle ? 'text-primary' : ''} onClick={() => setShuffle(value => !value)}><Shuffle /></Button>
          <Button variant="ghost" size="icon" disabled={!queue.length} aria-label={ru ? 'Предыдущая песня' : 'Piesa precedentă'} onClick={() => step(-1)}><SkipBack className="h-7 w-7" fill="currentColor" /></Button>
          <Button variant="secondary" size="icon" className="h-16 w-16 rounded-full bg-foreground text-background hover:bg-foreground/90" disabled={!ready || error || callActive} aria-label={playing ? (ru ? 'Пауза' : 'Pauză') : (ru ? 'Воспроизвести' : 'Redare')} onClick={() => playing ? player.current?.pauseVideo() : player.current?.playVideo()}>{playing ? <Pause className="h-8 w-8" fill="currentColor" /> : <Play className="h-8 w-8" fill="currentColor" />}</Button>
          <Button variant="ghost" size="icon" disabled={!queue.length} aria-label={ru ? 'Следующая песня' : 'Piesa următoare'} onClick={() => step(1)}><SkipForward className="h-7 w-7" fill="currentColor" /></Button>
          <Button variant="ghost" size="icon" aria-label={ru ? 'Повтор песни' : 'Repetă piesa'} aria-pressed={repeat} className={repeat ? 'text-primary' : ''} onClick={() => setRepeat(value => !value)}><Repeat /></Button>
        </div>
      </div>
    </footer>}
  </section>;
}
