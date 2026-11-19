import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { Pause, Play, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { mayPlayYouTube, type MusicTrack } from '@/lib/music';
import { useVoiceCalls } from './VoiceCalls';

type Player = { loadVideoById: (id: string) => void; playVideo: () => void; pauseVideo: () => void; destroy: () => void };
type YouTubeApi = { Player: new (element: HTMLElement, options: { width: string; height: string; videoId: string; playerVars: Record<string, string | number>; events: { onReady: () => void; onStateChange: (event: { data: number }) => void; onError: () => void } }) => Player };
declare global { interface Window { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void } }
const Context = createContext<{ track: MusicTrack | null; select: (track: MusicTrack) => void }>({ track: null, select: () => {} });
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
  const { busy: callActive } = useVoiceCalls();
  const { lang } = useI18n();
  const path = useRouterState({ select: state => state.location.pathname });
  const [track, setTrack] = useState<MusicTrack | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const current = useRef(track); current.current = track;
  const ru = lang === 'ru';
  useEffect(() => { setTrack(null); setPlaying(false); }, [userId]);
  const selected = !!track;
  useEffect(() => {
    if (!selected) return;
    let disposed = false;
    setError(false); setReady(false);
    void loadApi().then(api => {
      if (disposed || !container.current || !current.current) return;
      const host = document.createElement('div'); container.current.replaceChildren(host);
      player.current = new api.Player(host, {
        width: '100%', height: '200', videoId: current.current.videoId,
        playerVars: { autoplay: 1, playsinline: 1, controls: 1, origin: window.location.origin },
        events: {
          onReady: () => { if (!disposed) setReady(true); },
          onStateChange: event => { if (!disposed) setPlaying(event.data === 1); },
          onError: () => { if (!disposed) { setError(true); setPlaying(false); } },
        },
      });
    }).catch(() => { if (!disposed) setError(true); });
    return () => { disposed = true; player.current?.destroy(); player.current = null; };
  }, [selected]);
  useEffect(() => { if (ready && track) { setError(false); player.current?.loadVideoById(track.videoId); } }, [track?.videoId, ready]);
  useEffect(() => {
    const enforce = () => {
      const box = container.current?.getBoundingClientRect();
      const target = box ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) : null;
      const visible = document.visibilityState === 'visible' && !!target && !!container.current?.contains(target);
      if (!mayPlayYouTube(visible, userId, path, callActive)) player.current?.pauseVideo();
    };
    enforce(); document.addEventListener('visibilitychange', enforce);
    const timer = window.setInterval(enforce, 500);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', enforce); };
  }, [path, userId, ready, callActive]);
  return <Context.Provider value={{ track, select: setTrack }}>
    {children}
    {track && userId && <section aria-label={ru ? 'Плеер YouTube' : 'Player YouTube'} className={`fixed z-[65] left-1/2 -translate-x-1/2 w-[min(400px,100%)] border border-border bg-background ${path === '/muzica' ? 'top-[calc(4rem+env(safe-area-inset-top))]' : 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] [@media(max-height:500px)]:top-0 [@media(max-height:500px)]:bottom-auto'}`}>
      <div ref={container} className="h-[200px] w-full" />
      <div className="flex min-h-12 items-center gap-2 px-2 py-1">
        <Button variant="ghost" size="icon" disabled={!ready || error || callActive} aria-label={playing ? (ru ? 'Пауза' : 'Pauză') : (ru ? 'Воспроизвести' : 'Redare')} onClick={() => playing ? player.current?.pauseVideo() : player.current?.playVideo()}>{playing ? <Pause /> : <Play />}</Button>
        <Link to="/muzica" className="min-w-0 flex-1 truncate text-sm" title={track.title}>{track.title}</Link>
        <Button variant="ghost" size="icon" aria-label={ru ? 'Закрыть плеер' : 'Închide playerul'} onClick={() => { player.current?.pauseVideo(); setTrack(null); }}><X /></Button>
      </div>
      {error && <p role="alert" className="px-3 pb-2 text-sm text-destructive">{ru ? 'Видео недоступно. Выберите другое.' : 'Videoul nu este disponibil. Alege altul.'}</p>}
    </section>}
  </Context.Provider>;
}