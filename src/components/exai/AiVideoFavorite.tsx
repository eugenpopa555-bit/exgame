import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Heart, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { listMusicFavorites, saveMusicFavorite } from '@/lib/music.functions';
import type { MusicTrack } from '@/lib/music';

/** The same caller-owned favorites as Muzică; liking never starts video playback. */
export function AiVideoFavorite({ track, ru }: { track: MusicTrack; ru: boolean }) {
  const { userId } = useAuth();
  const client = useQueryClient();
  const list = useServerFn(listMusicFavorites);
  const save = useServerFn(saveMusicFavorite);
  const key = ['music-favorites', userId];
  const favorites = useQuery({ queryKey: key, queryFn: () => list(), enabled: !!userId });
  const liked = favorites.data?.some(item => item.videoId === track.videoId) ?? false;
  const mutation = useMutation({
    mutationFn: (input: { data: { track: MusicTrack; favorite: boolean } }) => save(input),
    onSuccess: async (result) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ['music-community'] }),
      ]);
      toast.success(result.saved
        ? ru ? 'Сохранено в Музыка → Избранное' : 'Salvat în Muzică → Favorite'
        : ru ? 'Удалено из избранного' : 'Scos din Favorite');
    },
    onError: () => toast.error(ru ? 'Не удалось сохранить. Попробуй ещё раз.' : 'Nu s-a putut salva. Încearcă din nou.'),
  });
  const label = liked ? ru ? 'Убрать из избранного' : 'Scoate din Favorite' : ru ? 'Сохранить в избранное' : 'Salvează în Favorite';
  return <div className="exai-video-favorite-row">
    <span>{ru ? 'Музыка · Избранное' : 'Muzică · Favorite'}</span>
    <button type="button" className="exai-video-favorite" aria-label={`${label}: ${track.title}`} aria-pressed={liked}
      disabled={!userId || favorites.isPending || favorites.isError || mutation.isPending}
      onClick={() => mutation.mutate({ data: { track, favorite: !liked } })}>
      {mutation.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Heart aria-hidden="true" fill={liked ? 'currentColor' : 'none'} />}
    </button>
    {favorites.isError && <button type="button" onClick={() => void favorites.refetch()}>{ru ? 'Повторить' : 'Reîncearcă'}</button>}
  </div>;
}