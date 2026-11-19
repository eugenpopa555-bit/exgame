import { useEffect, useRef } from 'react';
import { SkipForward } from 'lucide-react';
import { Button } from '@/components/ui/button';
import solo from '@/assets/race-solo-intro.mp4.asset.json';
import friends from '@/assets/race-friends-intro.mp4.asset.json';
import victory from '@/assets/race-victory.mp4.asset.json';
import disappointed from '@/assets/race-disappointed.mp4.asset.json';

const clips = { solo, friends, victory, disappointed };
export type RaceClip = keyof typeof clips;

export function RaceVideo({ clip, lang, onDone, deadline }: { clip: RaceClip; lang: string; onDone: () => void; deadline?: number | undefined }) {
  const video = useRef<HTMLVideoElement>(null);
  const done = useRef(false);
  const callback = useRef(onDone);
  callback.current = onDone;
  const complete = () => {
    if (done.current) return;
    done.current = true;
    video.current?.pause();
    callback.current();
  };
  useEffect(() => {
    const timeout = window.setTimeout(complete, deadline ? Math.max(0, deadline - Date.now()) : 14000);
    const media = video.current;
    let disposed = false;
    const playWithSound = () => {
      if (!media || disposed || done.current) return;
      media.muted = false;
      void media.play().catch(() => {
        if (disposed || done.current) return;
        // Some phone browsers block audible autoplay even after an earlier START.
        // Keep the clip moving and retry sound on the next ordinary gesture.
        media.muted = true;
        void media.play().catch(() => { /* SKIP remains available */ });
      });
    };
    playWithSound();
    window.addEventListener('pointerdown', playWithSound);
    window.addEventListener('keydown', playWithSound);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      window.removeEventListener('pointerdown', playWithSound);
      window.removeEventListener('keydown', playWithSound);
      media?.pause();
    };
  }, [deadline]);
  return <section className="race-video-overlay" role="dialog" aria-modal="true" aria-label={lang === 'ru' ? 'Видео гонки' : 'Video cursă'} data-race-clip={clip}>
    <video ref={video} src={clips[clip].url} autoPlay playsInline preload="auto" onEnded={complete} onError={complete} />
    <div className="race-video-actions">
      <Button variant="secondary" onClick={complete}><SkipForward />{lang === 'ru' ? 'Пропустить' : 'Sari peste'}</Button>
    </div>
  </section>;
}