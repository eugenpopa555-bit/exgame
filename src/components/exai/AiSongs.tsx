import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Download, Music } from 'lucide-react';
import { exaiFileUrl } from '@/lib/exai-account.functions';
import { APP_AGENT } from '@/lib/exai-account';
import { parseAttachments, type AiAttachment } from '@/lib/ex-ai';
import { ACCOUNT_MUSIC_DAILY, MUSIC_MIME, MUSIC_MS, aiSongs, songFileName } from '@/lib/ex-music';
import type { Words } from './GuestAi';

/** The song an answer offers: a button that composes it once, then the real recording with play and download. */
export function AiSongs({ id, body, attachments, T, onMade }: { id: string; body: string; attachments: AiAttachment[]; T: Words; onMade: (file: AiAttachment) => void }) {
  const song = useMemo(() => aiSongs(body)[0] ?? null, [body]);
  const ask = useServerFn(exaiFileUrl);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const made = song ? attachments.find((file) => file.mime === MUSIC_MIME && file.name === songFileName(song.title)) ?? null : null;
  const url = useQuery({ queryKey: ['exai-file', made?.path ?? null], enabled: !!made, staleTime: 50 * 60_000, gcTime: 55 * 60_000, retry: 1, queryFn: async () => (await ask({ data: { path: made!.path } })).url }).data ?? null;
  if (!song) return null;
  const seconds = Math.round(MUSIC_MS / 1000);
  const compose = async () => {
    if (busy) return;
    setBusy(true); setProblem(null);
    try {
      // The song keeps composing on the server even if this takes a minute; nothing here cuts it short.
      const reply = await fetch('/api/ex-ai-account-music', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messageId: id }) });
      const data = reply.ok ? await reply.json() as { attachment?: unknown; error?: unknown } : { error: 'failed' };
      const file = parseAttachments([data.attachment])[0];
      if (file) { onMade(file); return; }
      setProblem(data.error === 'limit' ? T(`Limita de ${ACCOUNT_MUSIC_DAILY} melodii pe zi a fost atinsă. Încearcă mâine.`, `Лимит в ${ACCOUNT_MUSIC_DAILY} песни в день исчерпан. Попробуй завтра.`, `The limit of ${ACCOUNT_MUSIC_DAILY} songs a day has been reached. Try again tomorrow.`)
        : data.error === 'busy' ? T('Melodia se compune deja. Mai așteaptă un minut și deschide din nou conversația.', 'Песня уже сочиняется. Подожди минуту и открой чат снова.', 'The song is already being composed. Wait a minute and open the conversation again.')
        : data.error === 'credits' ? T('Crearea de melodii este în pauză acum.', 'Создание песен сейчас на паузе.', 'Song creation is paused right now.')
        : T('Melodia nu a putut fi creată. Încearcă din nou.', 'Не удалось создать песню. Попробуй ещё раз.', 'The song could not be made. Try again.'));
    } catch { setProblem(T('Melodia nu a putut fi creată. Verifică internetul.', 'Не удалось создать песню. Проверь интернет.', 'The song could not be made. Check your internet connection.')); }
    finally { setBusy(false); }
  };
  const download = url ? `${url}${url.includes('?') ? '&' : '?'}download=${encodeURIComponent(songFileName(song.title))}` : null;
  return <div className="exsong" data-busy={busy || undefined}>
    <span className="exdoc-mark"><Music aria-hidden="true" /></span>
    <span className="exdoc-text"><strong>{song.title}</strong><small>{made ? T('Melodie creată de EX AI', 'Песня создана EX AI', 'Song made by EX AI') : T(`Melodie de ${seconds} de secunde`, `Песня на ${seconds} секунд`, `A ${seconds}-second song`)}</small></span>
    {made ? <>
      {url ? <audio className="exsong-player" controls preload="metadata" src={url} aria-label={song.title} /> : <span className="exsong-wait" />}
      {download && <a className="exglass-pill" href={download} {...(typeof navigator !== 'undefined' && navigator.userAgent.includes(APP_AGENT) ? {} : { download: songFileName(song.title) })}><Download aria-hidden="true" />{T('Descarcă', 'Скачать', 'Download')}</a>}
    </> : <>
      <button type="button" className="exglass-pill exfb-main" disabled={busy} onClick={() => void compose()}><Music aria-hidden="true" />{busy ? T('Se compune… până la un minut', 'Сочиняю… до минуты', 'Composing… up to a minute') : T('Creează melodia', 'Создать песню', 'Make the song')}</button>
      {problem && <p className="exsong-problem" role="alert">{problem}</p>}
    </>}
  </div>;
}
