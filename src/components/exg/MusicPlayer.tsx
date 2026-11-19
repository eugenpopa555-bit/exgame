import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { disposeMusicPlayer, mayPlayYouTube, recommendedMusic, type MusicTrack } from '@/lib/music';
import { useVoiceCalls } from './VoiceCalls';

type Player = { loadVideoById: (id: string) => void; playVideo: () => void; pauseVideo: () => void; destroy: () => void };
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
export function MusicVideo() {
  const { track, select } = useMusic();
  const { userId } = useAuth(); const { busy: callActive } = useVoiceCalls();
  const { lang } = useI18n(); const ru = lang === 'ru';
  const [playing, setPlaying] = useState(false); const [error, setError] = useState(false); const [ready, setReady] = useState(false);
  const container = useRef<HTMLDivElement>(null); const player = useRef<Player | null>(null);
  const current = useRef(track); current.current = track;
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
          onStateChange: event => { if (!disposed) setPlaying(event.data === 1); },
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
  const preview = track ?? recommendedMusic[0];
  if (!preview) return null;
  return <section aria-label={ru ? 'Плеер YouTube' : 'Player YouTube'} className="mb-6 overflow-hidden rounded-lg border border-primary bg-card shadow-glow">
    {track ? <div ref={container} className="h-[max(200px,56.25vw)] max-h-[252px] w-full [&_iframe]:h-full [&_iframe]:w-full" /> : <Button variant="ghost" className="relative h-auto w-full rounded-none p-0 hover:bg-card" aria-label={`${ru ? 'Воспроизвести' : 'Ascultă'} ${preview.title}`} onClick={() => select(preview)}>
      <img src={`https://i.ytimg.com/vi/${preview.videoId}/hqdefault.jpg`} alt={preview.title} className="aspect-video w-full object-cover" />
      <span className="absolute grid h-16 w-16 place-items-center rounded-full border-2 border-foreground bg-background/80 text-foreground shadow-glow"><Play className="h-8 w-8" fill="currentColor" /></span>
    </Button>}
    <div className="flex min-h-16 items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold">{preview.title}</h2><p className="text-xs text-muted-foreground">{preview.channelTitle}</p></div>
      {track && <><Button variant="ghost" size="icon" disabled={!ready || error || callActive} aria-label={playing ? (ru ? 'Пауза' : 'Pauză') : (ru ? 'Воспроизвести' : 'Redare')} onClick={() => playing ? player.current?.pauseVideo() : player.current?.playVideo()}>{playing ? <Pause /> : <Play />}</Button><Button variant="ghost" size="icon" aria-label={ru ? 'Закрыть плеер' : 'Închide playerul'} onClick={() => select(null)}><X /></Button></>}
    </div>
    {error && <p role="alert" className="px-3 pb-3 text-sm text-destructive">{ru ? 'Видео недоступно. Выберите другое.' : 'Videoul nu este disponibil. Alege altul.'}</p>}
  </section>;
}
