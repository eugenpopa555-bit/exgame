import { useQuery } from '@tanstack/react-query';
import { Film, RotateCw } from 'lucide-react';
import { hasVideo, type VideoView } from '@/lib/ex-video';
import type { Words } from './GuestAi';
import { VideoDownload } from './VideoDownload';

/** Rendering and polling can only read an existing job, never submit or regenerate it. */
export function AiGeneratedVideo({ id, body, T }: { id: string; body: string; T: Words }) {
  const query = useQuery({ queryKey: ['exai-video', id], enabled: hasVideo(body), retry: false,
    queryFn: async (): Promise<VideoView> => {
      const response = await fetch('/api/ex-ai-account-video', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messageId: id }) });
      if (!response.ok) throw new Error('Video unavailable');
      return response.json();
    },
    refetchInterval: (q) => q.state.error || ['failed', 'unknown', 'busy'].includes(q.state.data?.state ?? '') ? false : q.state.data?.state === 'completed' ? 45 * 60_000 : 5000,
  });
  if (!hasVideo(body)) return null;
  const result = query.data;
  const failed = result && ['failed', 'unknown', 'busy'].includes(result.state);
  return <section className="exai-generated-video" aria-label={T('Videoclip EX AI', 'Видео EX AI', 'EX AI video')}>
    <strong><Film size={20} />{T('Videoclip EX AI', 'Видео EX AI', 'EX AI video')}</strong>
    {result?.url ? <video key={result.url} controls playsInline preload="none" aria-label={T('Privește videoclipul', 'Смотреть видео', 'Watch the video')} src={result.url} /> : <div className="exai-video-state" role="status">
      <Film size={32} />
      <p>{query.isError ? T('Progresul nu a putut fi verificat. Clipul nu este regenerat.', 'Не удалось проверить прогресс. Видео не создаётся заново.', 'Progress could not be checked. The video is not regenerated.') : failed ? result.state === 'unknown' ? T('Generarea nu este confirmată. Nu trimite din nou aceeași cerere: clipul poate fi încă în lucru.', 'Генерация не подтверждена. Не отправляй запрос снова: видео ещё может создаваться.', 'Generation is unconfirmed. Do not resend the request: the video may still be processing.') : result.state === 'busy' ? T('Un alt videoclip este în lucru. Așteaptă finalizarea lui.', 'Другое видео ещё создаётся. Дождись завершения.', 'Another video is still processing. Wait for it to finish.') : T('Videoclipul nu a putut fi creat. Verifică limitele și pauza din Admin.', 'Не удалось создать видео. Проверь лимиты и паузу в Admin.', 'The video could not be made. Check limits and the Admin pause.') : result?.state === 'saving' ? T('Salvez videoclipul…', 'Сохраняю видео…', 'Saving the video…') : T('Creez videoclipul…', 'Создаю видео…', 'Making the video…')}</p>
      {!failed && !query.isError && <><progress max={100} {...(result?.progress ? { value: result.progress } : {})} />{!!result?.progress && <small>{result.progress}%</small>}</>}
      {(query.isError || result?.state === 'unknown') && <button type="button" className="exai-copy" onClick={() => void query.refetch()}><RotateCw size={16} />{T('Verifică progresul', 'Проверить прогресс', 'Check progress')}</button>}
    </div>}
    {result?.url && <VideoDownload urls={[result.url]} clip={result.url} title="EX AI video" T={T} />}
  </section>;
}
