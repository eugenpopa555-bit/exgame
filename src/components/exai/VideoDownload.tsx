import { useEffect, useRef, useState } from 'react';
import { Download, FolderArchive, X } from 'lucide-react';
import { archiveFilm, deliverVideo, exportClip, FilmExportError, filmExportName, mergeFilm } from '@/lib/ex-film-export';
import type { Words } from './GuestAi';

/** Prepare first, then save on a fresh tap so Safari never loses the saving gesture. */
export function VideoDownload({ urls, clip, complete = false, film = false, title, T }: { urls: string[]; clip: string; complete?: boolean; film?: boolean; title: string; T: Words }) {
  const [ready, setReady] = useState<{ blob: Blob; name: string } | null>(null);
  const [busy, setBusy] = useState(false), [saving, setSaving] = useState(false), [done, setDone] = useState(0), [error, setError] = useState('');
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => { control.current?.abort(); }, []);
  const prepare = async (kind: 'clip' | 'film' | 'zip') => {
    if (control.current || (kind === 'film' && !complete)) return;
    const abort = new AbortController(); control.current = abort;
    setReady(null); setError(''); setDone(0); setBusy(true);
    try {
      const blob = kind === 'film' ? await mergeFilm(urls, abort.signal, setDone) : kind === 'zip' ? await archiveFilm(urls, abort.signal, setDone) : await exportClip(clip, abort.signal);
      abort.signal.throwIfAborted();
      const suffix = kind === 'zip' ? 'zip' : blob.type === 'video/webm' ? 'webm' : 'mp4';
      setReady({ blob, name: filmExportName(kind === 'clip' && film ? `${title} - ${T('secvență', 'сцена', 'sequence')}` : title, suffix) });
    } catch (e) {
      if (!abort.signal.aborted) setError(e instanceof FilmExportError && e.code === 'incompatible' ? T('Secvențele au formate diferite și nu pot fi unite fără conversie. Descarcă arhiva ZIP: păstrează toate secvențele în ordine.', 'Сцены имеют разные форматы и требуют конвертации. Скачай ZIP: все сцены сохранятся по порядку.', 'These sequences have different formats and need conversion. Download the ZIP to keep all sequences in order.') : e instanceof FilmExportError && e.code === 'size' ? T('Exportul depășește limita sigură de 96 MB pe acest dispozitiv. Descarcă secvențele separat.', 'Экспорт превышает безопасный лимит 96 МБ. Скачивай сцены отдельно.', 'The export exceeds the safe 96 MB device limit. Download the sequences separately.') : T('Nu am putut pregăti fișierul. Verifică internetul și încearcă din nou; filmul nu este regenerat.', 'Не удалось подготовить файл. Проверь интернет и повтори; фильм не создаётся заново.', 'The file could not be prepared. Check your connection and try again; the film is not regenerated.'));
    } finally { if (control.current === abort) { control.current = null; setBusy(false); } }
  };
  const save = async () => {
    if (!ready || saving) return; setSaving(true); setError('');
    try { await deliverVideo(ready.blob, ready.name); }
    catch { setError(T('Telefonul nu a putut salva fișierul. În aplicația Android limita este 24 MB; pentru fișiere mai mari folosește exgame.app/exai în browserul telefonului.', 'Телефон не смог сохранить файл. В Android-приложении лимит 24 МБ; большие файлы скачивай через exgame.app/exai в браузере телефона.', 'The phone could not save the file. The Android app has a 24 MB limit; for larger files use exgame.app/exai in the phone browser.')); }
    finally { setSaving(false); }
  };
  return <div className="exai-video-download">
    {!busy && <div className="exai-video-download-actions">
      <button type="button" className="exai-copy" disabled={saving} onClick={() => void prepare('clip')}><Download size={16} />{film ? T('Pregătește secvența', 'Подготовить сцену', 'Prepare sequence') : T('Pregătește descărcarea', 'Подготовить скачивание', 'Prepare download')}</button>
      {film && <><button type="button" className="exai-copy" disabled={!complete || saving} onClick={() => void prepare('film')}><Download size={16} />{T('Pregătește filmul MP4', 'Подготовить фильм MP4', 'Prepare MP4 film')}</button><button type="button" className="exai-copy" disabled={saving} onClick={() => void prepare('zip')}><FolderArchive size={16} />{T('Secvențe ZIP', 'Сцены ZIP', 'Sequences ZIP')}</button></>}
    </div>}
    {busy && <div role="status"><span>{T('Pregătesc fișierul…', 'Подготавливаю файл…', 'Preparing the file…')} {film && `${done} / ${urls.length}`}</span><button type="button" className="exai-copy" onClick={() => { control.current?.abort(); }}><X size={16} />{T('Anulează descărcarea', 'Отменить скачивание', 'Cancel download')}</button></div>}
    {ready && !busy && <div className="exai-video-download-ready"><small>{ready.name} · {(ready.blob.size / 1024 / 1024).toFixed(1)} MB</small><button type="button" className="exai-copy" disabled={saving} onClick={() => void save()}><Download size={16} />{saving ? T('Se deschide salvarea…', 'Открываю сохранение…', 'Opening save…') : T('Descarcă fișierul', 'Скачать файл', 'Download file')}</button></div>}
    {film && !complete && <small>{T('Filmul MP4 complet devine disponibil după ultima secvență. Poți salva acum secvențele create.', 'Полный MP4 доступен после последней сцены. Уже готовые сцены можно сохранить сейчас.', 'The complete MP4 is available after the last sequence. You can save finished sequences now.')}</small>}
    {error && <p role="alert">{error}</p>}
    {ready && !busy && <small>{T('Pe iPhone, alege „Salvează în Fișiere” din fereastra de partajare.', 'На iPhone выбери «Сохранить в Файлы» в окне отправки.', 'On iPhone, choose “Save to Files” in the share sheet.')}</small>}
  </div>;
}