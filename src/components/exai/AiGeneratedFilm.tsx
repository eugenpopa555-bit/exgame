import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clapperboard, Play, RotateCw, SkipBack, SkipForward, Square } from 'lucide-react';
import { hasFilm, type FilmView } from '@/lib/ex-film';
import { VIDEO_SECONDS } from '@/lib/ex-video';
import type { Words } from './GuestAi';
import { VideoDownload } from './VideoDownload';
import { canExportFilm } from '@/lib/ex-film-export';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * One film made of linked sequences. The card reads the film's state and, while it stays open,
 * that same request lets the server start the next sequence; it never orders a film by itself.
 */
export function AiGeneratedFilm({ id, body, T }: { id: string; body: string; T: Words }) {
  const client = useQueryClient();
  const film = hasFilm(body);
  const links = useRef<{ urls: string[]; at: number }>({ urls: [], at: 0 });
  const ask = async (action?: 'stop' | 'resume'): Promise<FilmView> => {
    // Links are asked again when a sequence is added or before the old ones expire.
    const fresh = Date.now() - links.current.at < 2 * 3600_000;
    const response = await fetch('/api/ex-ai-account-film', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messageId: id, known: fresh ? links.current.urls.length : 0, ...(action ? { action } : {}) }) });
    if (!response.ok) throw new Error('Film unavailable');
    const view = (await response.json()) as FilmView;
    if (view.urls) links.current = { urls: view.urls, at: Date.now() };
    return { ...view, urls: links.current.urls.slice(0, view.done) };
  };
  const query = useQuery({ queryKey: ['exai-film', id], enabled: film, retry: false, queryFn: () => ask(),
    refetchInterval: (q) => q.state.error ? false : q.state.data?.state === 'planning' || q.state.data?.state === 'running' ? 5000 : q.state.data?.state === 'completed' ? 60 * 60_000 : false,
  });
  const [index, setIndex] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [acting, setActing] = useState(false);
  const screen = useRef<HTMLVideoElement>(null);
  const result = query.data;
  const urls = result?.urls ?? [];
  const current = Math.min(index, Math.max(0, urls.length - 1));
  // A sequence chosen while the film rolls starts by itself; the first one waits for the person's tap.
  useEffect(() => { if (rolling) void screen.current?.play().catch(() => setRolling(false)); }, [current, rolling]);
  if (!film) return null;
  const act = async (action: 'stop' | 'resume') => {
    setActing(true);
    try { client.setQueryData(['exai-film', id], await ask(action)); } catch { /* The next check shows the real state. */ }
    setActing(false);
  };
  const go = (to: number) => { if (to >= 0 && to < urls.length) setIndex(to); };
  const working = result?.state === 'planning' || result?.state === 'running';
  const halted = result?.state === 'failed' || result?.state === 'stopped' || result?.state === 'unknown';
  const canResume = halted && !!result && result.total > 0 && result.done < result.total && result.reason !== 'plan';
  const label = T('Film EX AI', 'Фильм EX AI', 'EX AI film');
  const note = !result ? (query.isError ? T('Starea filmului nu a putut fi verificată. Nimic nu este creat din nou.', 'Не удалось проверить состояние фильма. Ничего не создаётся заново.', 'The film could not be checked. Nothing is made again.') : T('Deschid filmul…', 'Открываю фильм…', 'Opening the film…'))
    : result.state === 'busy' ? T('Un alt film sau videoclip este în lucru. Așteaptă să se termine, apoi trimite din nou cererea.', 'Другой фильм или видео ещё создаётся. Дождись завершения и отправь запрос снова.', 'Another film or video is still in work. Wait for it to finish, then send the request again.')
    : result.state === 'planning' ? T('Scriu scenariul: aceleași personaje și aceeași poveste în toate secvențele…', 'Пишу сценарий: одни и те же герои и одна история во всех сценах…', 'Writing the screenplay: the same characters and one story in every sequence…')
    : result.state === 'running' ? T(`Creez secvența ${result.done + 1} din ${result.total}. Ține conversația deschisă: filmul înaintează doar cât este deschisă.`, `Создаю сцену ${result.done + 1} из ${result.total}. Не закрывай чат: фильм создаётся, только пока он открыт.`, `Making sequence ${result.done + 1} of ${result.total}. Keep this chat open: the film moves on only while it is open.`)
    : result.state === 'completed' ? ''
    : result.state === 'stopped' ? T(`Film oprit la secvența ${result.done} din ${result.total}.`, `Фильм остановлен на сцене ${result.done} из ${result.total}.`, `Film stopped at sequence ${result.done} of ${result.total}.`)
    : result.state === 'unknown' ? T('O secvență nu este confirmată: poate fi încă în lucru. „Continuă filmul” o comandă din nou și poate consuma credite a doua oară.', 'Одна сцена не подтверждена: возможно, она ещё создаётся. «Продолжить фильм» закажет её снова и может потратить кредиты второй раз.', 'One sequence is unconfirmed: it may still be in work. “Continue the film” orders it again and may spend credits twice.')
    : result.reason === 'credits' ? T('Filmul s-a oprit: creditele AI sunt epuizate sau puse pe pauză din Admin.', 'Фильм остановлен: AI-кредиты закончились или поставлены на паузу в Admin.', 'The film stopped: AI credits ran out or are paused in Admin.')
    : result.reason === 'limit' ? T('Limita zilnică de filme a fost atinsă.', 'Дневной лимит фильмов исчерпан.', 'The daily film limit was reached.')
    : result.reason === 'plan' ? T('Scenariul nu a putut fi scris. Trimite din nou cererea.', 'Не удалось написать сценарий. Отправь запрос снова.', 'The screenplay could not be written. Send the request again.')
    : T(`O secvență nu a putut fi creată. Filmul are ${result.done} din ${result.total} secvențe.`, `Одну сцену не удалось создать. В фильме ${result.done} из ${result.total} сцен.`, `A sequence could not be made. The film has ${result.done} of ${result.total} sequences.`);
  return <section className="exai-generated-video exai-film" aria-label={label}>
    <strong><Clapperboard size={20} /><span>{result?.title || label}</span>{!!result?.total && <small>{clock(result.total * VIDEO_SECONDS)}</small>}</strong>
    {urls.length > 0 && <>
      <video ref={screen} key={current} controls playsInline preload={rolling ? 'auto' : 'none'} src={urls[current]} aria-label={T(`Secvența ${current + 1} din ${result?.total ?? urls.length}`, `Сцена ${current + 1} из ${result?.total ?? urls.length}`, `Sequence ${current + 1} of ${result?.total ?? urls.length}`)}
        onPlay={() => setRolling(true)} onEnded={() => { if (current + 1 < urls.length) setIndex(current + 1); else setRolling(false); }} />
      {/* The next sequence is fetched only while the film is playing, so the cut between them is short. */}
      {rolling && urls[current + 1] && <video hidden muted preload="auto" src={urls[current + 1]} />}
      <div className="exai-film-bar">
        <button type="button" onClick={() => go(current - 1)} disabled={current === 0} aria-label={T('Secvența anterioară', 'Предыдущая сцена', 'Previous sequence')}><SkipBack size={18} /></button>
        {!rolling && <button type="button" onClick={() => { setIndex(0); setRolling(true); }} aria-label={T('Privește de la început', 'Смотреть сначала', 'Watch from the start')}><Play size={18} /></button>}
        <span aria-live="off">{T('Secvența', 'Сцена', 'Sequence')} {current + 1} / {result?.total ?? urls.length} · {clock(current * VIDEO_SECONDS)}</span>
        <button type="button" onClick={() => go(current + 1)} disabled={current + 1 >= urls.length} aria-label={T('Secvența următoare', 'Следующая сцена', 'Next sequence')}><SkipForward size={18} /></button>
      </div>
      <VideoDownload urls={urls} clip={urls[current]!} film complete={!!result && canExportFilm(result.state, result.done, result.total, urls.length)} title={result?.title || label} T={T} />
    </>}
    {(note || working || canResume) && <div className={urls.length ? 'exai-film-note' : 'exai-video-state'} role="status">
      {!urls.length && <Clapperboard size={32} />}
      {note && <p>{note}</p>}
      {working && !!result && <><progress max={Math.max(1, result.total * 100)} value={result.done * 100 + result.progress} /><small>{result.done} / {result.total}</small></>}
      {result?.state === 'running' && <button type="button" className="exai-copy" disabled={acting} onClick={() => void act('stop')}><Square size={16} />{T('Oprește filmul', 'Остановить фильм', 'Stop the film')}</button>}
      {canResume && <button type="button" className="exai-copy" disabled={acting} onClick={() => void act('resume')}><Play size={16} />{T('Continuă filmul', 'Продолжить фильм', 'Continue the film')}</button>}
      {query.isError && <button type="button" className="exai-copy" onClick={() => void query.refetch()}><RotateCw size={16} />{T('Verifică din nou', 'Проверить снова', 'Check again')}</button>}
    </div>}
  </section>;
}
