import { useEffect, useRef, useState } from 'react';
import { SkipForward, Volume2, VolumeX } from 'lucide-react';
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
  const [muted, setMuted] = useState(true);
  const complete = () => {
    if (done.current) return;
    done.current = true;
    video.current?.pause();
    callback.current();
  };
  useEffect(() => {
    const timeout = window.setTimeout(complete, deadline ? Math.max(0, deadline - Date.now()) : 14000);
    const media = video.current;
    if (media) void media.play().catch(() => { /* skip remains available */ });
    return () => { clearTimeout(timeout); media?.pause(); };
  }, [deadline]);
  return <section className="race-video-overlay" role="dialog" aria-modal="true" aria-label={lang === 'ru' ? 'Видео гонки' : 'Video cursă'} data-race-clip={clip}>
    <video ref={video} src={clips[clip].url} autoPlay muted={muted} playsInline preload="auto" onEnded={complete} onError={complete} />
    <div className="race-video-actions">
      <Button variant="secondary" size="icon" aria-label={lang === 'ru' ? 'Звук' : 'Sunet'} onClick={() => setMuted(value => !value)}>{muted ? <VolumeX /> : <Volume2 />}</Button>
      <Button variant="secondary" onClick={complete}><SkipForward />{lang === 'ru' ? 'Пропустить' : 'Sari peste'}</Button>
    </div>
  </section>;
}