import { Link } from '@tanstack/react-router';
import { musicCoverUrl, sharedMusicTrack } from '@/lib/music-share';
export function SharedMusicCard({ body }: { body: string }) {
  const track = sharedMusicTrack(body);
  if (!track) return null;
  return <Link to="/piesa/$id" params={{ id: track.videoId }} search={{ title: track.title, artist: track.channelTitle }} className="mt-2 block overflow-hidden rounded-lg border border-border bg-background text-foreground">
    <img src={musicCoverUrl(track.videoId)} alt={track.title} width={320} height={240} loading="lazy" className="aspect-[4/3] w-full object-cover" />
    <div className="p-3"><p className="text-xs text-primary">🎵 EX GAMING</p><p className="mt-1 break-words font-semibold">{track.title}</p><p className="mt-1 break-words text-xs text-muted-foreground">{track.channelTitle}</p><p className="mt-2 text-xs text-muted-foreground">exgame.app/piesa/{track.videoId}</p></div>
  </Link>;
}