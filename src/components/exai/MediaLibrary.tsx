import { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Download, File as FileIcon, FileText, Grid2X2, Heart, Image, Info, MoreHorizontal, Music, Pencil, Search, Share2, Trash2, Upload, Video, X, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { exaiMediaDocumentSources, exaiMediaList, exaiMediaUpdate, exaiMediaUrl } from '@/lib/exai-media.functions';
import { mediaFilter, mediaSize, type MediaFile, type MediaCategory } from '@/lib/exai-media';
import { localMediaList, readLocalMedia, saveLocalMedia } from '@/lib/exai-media-local';
import { mediaBytes, offline } from '@/lib/exai-offline';
import type { Words } from './GuestAi';
import { MediaViewer } from './MediaViewer';
import { preserveDocuments } from '@/lib/exai-media-docs';
import { useBackClose } from '@/lib/back-stack';

function MediaTile({ file, selected, selecting, saved, T, open, choose, menu }: { file: MediaFile; selected: boolean; selecting: boolean; saved: boolean; T: Words; open: () => void; choose: () => void; menu: () => void }) {
  const getUrl = useServerFn(exaiMediaUrl); const ref = useRef<HTMLDivElement>(null); const [visible, setVisible] = useState(false);
  useEffect(() => { const el = ref.current; if (!el) return; const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); } }, { rootMargin: '100px' }); observer.observe(el); return () => observer.disconnect(); }, []);
  const image = useQuery({ queryKey: ['exai-media-url', file.id], enabled: visible && file.category === 'images' && navigator.onLine, queryFn: () => getUrl({ data: { id: file.id, download: false } }), staleTime: 8 * 60_000, retry: 1 });
  const Icon = file.category === 'images' ? Image : file.category === 'videos' ? Video : file.category === 'audio' ? Music : file.category === 'pdf' || file.category === 'documents' ? FileText : FileIcon;
  return <div className="exmedia-tile" ref={ref} data-selected={selected}>
    <button type="button" className="exmedia-cover" aria-label={`${selecting ? T('Selectează', 'Выбрать', 'Select') : T('Deschide', 'Открыть', 'Open')} ${file.name}`} onClick={selecting ? choose : open}>
      {file.category === 'images' && image.data?.url ? <img src={image.data.url} alt={file.name} loading="lazy" decoding="async" /> : <Icon aria-hidden="true" />}
      {selected && <span className="exmedia-selected"><Check /></span>}{file.favorite && <Heart className="exmedia-favorite" fill="currentColor" />}
    </button>
    <div className="exmedia-caption"><div><strong title={file.name}>{file.name}</strong><small>{mediaSize(file.size_bytes)}{saved ? ` · ${T('Offline', 'Офлайн', 'Offline')}` : ''}</small></div><button type="button" aria-label={`${T('Opțiuni pentru', 'Действия для', 'Options for')} ${file.name}`} onClick={menu}><MoreHorizontal /></button></div>
  </div>;
}
/** Replaces the original photo gallery in place. No second navigation entry. */
export function MediaLibrary({ T, owner, onChat }: { T: Words; owner: string; onChat: (id: string) => void }) {
  const sources = useServerFn(exaiMediaDocumentSources);
  const list = useServerFn(exaiMediaList), update = useServerFn(exaiMediaUpdate), sign = useServerFn(exaiMediaUrl); const client = useQueryClient();
  const [category, setCategory] = useState('all'), [search, setSearch] = useState(''), [sort, setSort] = useState<'date' | 'size' | 'type'>('date');
  const [indexing, setIndexing] = useState(false);
  const [online, setOnline] = useState(true), [selecting, setSelecting] = useState(false), [selected, setSelected] = useState(new Set<string>()), [action, setAction] = useState<MediaFile | null>(null);
  const [viewer, setViewer] = useState<{ file: MediaFile; url: string; blob: Blob | null } | null>(null), [busy, setBusy] = useState(false), [progress, setProgress] = useState<{ id: string; bytes: number; total: number } | null>(null);
  const [rename, setRename] = useState<MediaFile | null>(null), [name, setName] = useState(''), [info, setInfo] = useState<MediaFile | null>(null), [remove, setRemove] = useState<MediaFile[] | null>(null);
  const input = useRef<HTMLInputElement>(null); const objectUrl = useRef<string | null>(null);
  const requestId = useRef(0);
  const problem = () => toast.error(T('Operația nu a reușit. Verifică internetul sau spațiul liber și încearcă din nou.', 'Не получилось. Проверь интернет или свободное место и повтори.', 'Could not complete. Check your connection or free storage and retry.'));
  useEffect(() => { const changed = () => setOnline(navigator.onLine); changed(); window.addEventListener('online', changed); window.addEventListener('offline', changed); return () => { window.removeEventListener('online', changed); window.removeEventListener('offline', changed); }; }, []);
  useEffect(() => () => { requestId.current++; if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);
  const locals = useQuery({ queryKey: ['exai-media-local', owner], queryFn: () => localMediaList(owner), enabled: !!owner });
  const offlineFiles = locals.data ?? []; const offlineIds = useMemo(() => new Set(offlineFiles.map((f) => f.id)), [offlineFiles]);
  const remote = useInfiniteQuery({ queryKey: ['exai-media', category, search, sort], enabled: online && category !== 'offline', initialPageParam: 0,
    queryFn: ({ pageParam }) => list({ data: { category: category as 'all' | 'favorites' | MediaCategory, search, sort, offset: pageParam } }), getNextPageParam: (last, pages) => last.more ? pages.reduce((n, p) => n + p.files.length, 0) : undefined, staleTime: 15000 });
  const files = useMemo(() => {
    if (online && category !== 'offline') return remote.data?.pages.flatMap((p) => p.files) ?? [];
    return offlineFiles.filter((f) => mediaFilter(f, category, search, offlineIds)).sort((a, b) => sort === 'size' ? b.size_bytes - a.size_bytes : sort === 'type' ? a.mime.localeCompare(b.mime) : b.created_at.localeCompare(a.created_at));
  }, [online, category, remote.data, offlineFiles, search, sort, offlineIds]);
  useEffect(() => {
    if (!online) return;
    let active = true; const controller = new AbortController();
    void (async () => {
      setIndexing(true); let offset = 0;
      try { for (;;) {
        const page = await sources({ data: { offset } }); if (!active || !page.scanned) break;
        for (const m of page.messages) { if (!active) break; await preserveDocuments(m.id, m.body, controller.signal); }
        offset += page.scanned; if (page.messages.length) await client.invalidateQueries({ queryKey: ['exai-media'] }); if (!page.more) break;
      } } catch { if (active) toast.error(T('Unele documente vechi nu s-au adăugat. Redeschide biblioteca pentru a încerca din nou.', 'Некоторые старые документы не добавлены. Открой медиатеку снова.', 'Some older documents were not added. Reopen the library to retry.')); }
      finally { if (active) setIndexing(false); }
    })();
    return () => { active = false; controller.abort(); };
  }, [online, sources, client, T]);
  const mutation = useMutation({ mutationFn: (variables: { data: { ids: string[]; name?: string; favorite?: boolean; remove: boolean } }) => update(variables), onSuccess: async (result, variables) => { if (!result.ok) { problem(); return; } if (variables.data.remove && owner) { for (const id of variables.data.ids) await offline({ op: 'delete', owner, id: `media-${id}` }); await client.invalidateQueries({ queryKey: ['exai-media-local', owner] }); } setSelected(new Set()); setRemove(null); setRename(null); await client.invalidateQueries({ queryKey: ['exai-media'] }); }, onError: problem });
  const closeViewer = () => { requestId.current++; setViewer(null); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = null; };
  const open = async (file: MediaFile) => {
    const version = ++requestId.current; setBusy(true); setAction(null);
    try {
      let blob = owner && offlineIds.has(file.id) ? await readLocalMedia(owner, file.id) : null;
      let url = '';
      if (blob) url = URL.createObjectURL(blob);
      else {
        if (!online) throw new Error('Offline copy unavailable');
        url = (await sign({ data: { id: file.id, download: false } })).url;
        if (file.category === 'pdf' || file.category === 'documents' || file.mime.startsWith('text/')) { const r = await fetch(url); if (!r.ok) throw new Error('File unavailable'); blob = await r.blob(); }
      }
      if (version !== requestId.current) { if (url.startsWith('blob:')) URL.revokeObjectURL(url); return; }
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = url.startsWith('blob:') ? url : null;
      setViewer({ file, url, blob });
    } catch { if (version === requestId.current) problem(); } finally { if (version === requestId.current) setBusy(false); }
  };
  const download = async (file: MediaFile) => {
    try {
      const local = owner && offlineIds.has(file.id) ? await readLocalMedia(owner, file.id) : null;
      if (local) { const { deliverFile } = await import('@/lib/ex-doc-build'); await deliverFile(local, file.name); return; }
      if (online) { const url = (await sign({ data: { id: file.id, download: true } })).url; const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); }
      else { const blob = await readLocalMedia(owner, file.id); if (!blob) throw new Error('Missing'); const { deliverFile } = await import('@/lib/ex-doc-build'); await deliverFile(blob, file.name); }
    } catch { problem(); }
  };
  const share = async (file: MediaFile) => {
    setBusy(true);
    try {
      let blob = owner ? await readLocalMedia(owner, file.id) : null;
      if (!blob) { const url = (await sign({ data: { id: file.id, download: false } })).url; const r = await fetch(url); if (!r.ok) throw new Error('Missing'); blob = await r.blob(); }
      // Prepared first, then a second explicit tap retains Safari's user activation.
      const url = URL.createObjectURL(blob); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = url; setViewer({ file, url, blob });
      setAction(null);
      toast.info(T('Apasă „Distribuie fișierul” în fereastra deschisă.', 'Нажми «Поделиться файлом» в открытом окне.', 'Tap “Share file” in the opened viewer.'));
    } catch { problem(); } finally { setBusy(false); }
  };
  const saveOffline = async (file: MediaFile) => {
    if (!owner || busy) return; setBusy(true); setAction(null); setProgress({ id: file.id, bytes: 0, total: file.size_bytes });
    try { const url = (await sign({ data: { id: file.id, download: false } })).url; await saveLocalMedia(owner, file, url, (bytes, total) => setProgress({ id: file.id, bytes, total })); await client.invalidateQueries({ queryKey: ['exai-media-local', owner] }); toast.success(T('Originalul este salvat offline.', 'Оригинал сохранён офлайн.', 'Original saved offline.')); }
    catch { problem(); } finally { setBusy(false); setProgress(null); }
  };
  const eraseLocal = async (file: MediaFile) => { try { await offline({ op: 'delete', owner, id: `media-${file.id}` }); client.setQueryData<MediaFile[]>(['exai-media-local', owner], (old) => (old ?? []).filter((f) => f.id !== file.id)); await client.invalidateQueries({ queryKey: ['exai-media-local', owner] }); setAction(null); } catch { problem(); } };
  const chosen = files.filter((f) => selected.has(f.id));
  useBackClose(!!action, () => setAction(null)); useBackClose(!!rename || !!info || !!remove, () => { setRename(null); setInfo(null); setRemove(null); });
  const categories = [
    ['all', Grid2X2, T('Toate fișierele', 'Все файлы', 'All files')], ['images', Image, T('Fotografii și imagini', 'Фото и изображения', 'Photos and images')], ['videos', Video, T('Videoclipuri', 'Видео', 'Videos')],
    ['pdf', FileText, T('PDF-uri', 'PDF', 'PDFs')], ['audio', Music, T('Audio și muzică', 'Аудио и музыка', 'Audio and music')], ['documents', FileText, T('Documente', 'Документы', 'Documents')], ['other', FileIcon, T('Alte fișiere', 'Другие файлы', 'Other files')], ['favorites', Heart, T('Favorite', 'Избранное', 'Favorites')], ['offline', Download, T('Descărcate offline', 'Скачано офлайн', 'Downloaded offline')],
  ] as const;
  return <section className="exmedia" aria-label={T('Biblioteca media personală', 'Личная медиатека', 'Personal media library')}>
    <div className="exmedia-intro"><span>{T('Fișierele tale. Într-un singur loc.', 'Твои файлы. В одном месте.', 'Your files. All together.')}</span><small>{online ? T('Private · sincronizate cu contul', 'Личные · синхронизация с аккаунтом', 'Private · synced with your account') : T('Fără internet · numai copiile locale', 'Без интернета · только локальные копии', 'Offline · local copies only')}</small></div>
    <nav className="exmedia-categories" aria-label={T('Categorii media', 'Категории медиа', 'Media categories')}>{categories.map(([id, Icon, label]) => <button key={id} type="button" aria-pressed={category === id} onClick={() => { setCategory(id); setSelected(new Set()); }}><Icon aria-hidden="true" /><span>{label}</span></button>)}</nav>
    <div className="exmedia-tools"><label className="exmedia-search"><Search aria-hidden="true" /><input type="search" value={search} maxLength={120} onChange={(e) => setSearch(e.currentTarget.value)} placeholder={T('Caută după nume', 'Поиск по имени', 'Search by name')} aria-label={T('Caută după nume', 'Поиск по имени', 'Search by name')} /></label>
      <select aria-label={T('Sortează fișierele', 'Сортировка файлов', 'Sort files')} value={sort} onChange={(e) => setSort(e.currentTarget.value as typeof sort)}><option value="date">{T('Dată', 'Дата', 'Date')}</option><option value="size">{T('Dimensiune', 'Размер', 'Size')}</option><option value="type">{T('Tip', 'Тип', 'Type')}</option></select>
      <button type="button" aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setSelected(new Set()); }}>{selecting ? T('Gata', 'Готово', 'Done') : T('Selectează', 'Выбрать', 'Select')}</button>
      <button type="button" disabled={!online || busy} aria-label={T('Încarcă fișiere', 'Загрузить файлы', 'Upload files')} onClick={() => input.current?.click()}><Upload /></button>
      <input ref={input} hidden type="file" multiple onChange={(e) => { const uploads = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ''; void (async () => { setBusy(true); try { for (const file of uploads.slice(0, 30)) { if (file.size > 24 * 1024 * 1024) throw new Error('Limit'); const result = await fetch('/api/ex-ai-media-upload', { method: 'POST', credentials: 'same-origin', headers: { 'x-file-name': encodeURIComponent(file.name), 'content-type': 'application/octet-stream' }, body: file }); if (!result.ok) throw new Error('Upload'); } await client.invalidateQueries({ queryKey: ['exai-media'] }); } catch { problem(); } finally { setBusy(false); } })(); }} />
    </div>
    {chosen.length > 0 && <div className="exmedia-batch"><strong>{chosen.length} {T('selectate', 'выбрано', 'selected')}</strong><button type="button" disabled={!online || mutation.isPending} onClick={() => mutation.mutate({ data: { ids: chosen.slice(0, 30).map((f) => f.id), favorite: true, remove: false } })}><Heart />{T('Favorite', 'Избранное', 'Favorites')}</button><button type="button" disabled={busy || !online} onClick={() => { void (async () => { for (const file of chosen.slice(0, 30)) await saveOffline(file); })(); }}><Download />{T('Offline', 'Офлайн', 'Offline')}</button><button type="button" disabled={!online} onClick={() => setRemove(chosen.slice(0, 30))}><Trash2 />{T('Șterge', 'Удалить', 'Delete')}</button></div>}
    {indexing && <p role="status">{T('Se adaugă documentele conversațiilor existente…', 'Добавляются документы из существующих чатов…', 'Adding documents from existing conversations…')}</p>}
    {progress && <div className="exmedia-progress" role="status"><span>{T('Se descarcă originalul…', 'Скачивание оригинала…', 'Downloading original…')} {mediaSize(progress.bytes)} / {mediaSize(progress.total)}</span><progress max={progress.total || undefined} value={progress.total ? progress.bytes : undefined} /></div>}
    {busy && !progress && <p role="status">{T('Se pregătește fișierul…', 'Подготовка файла…', 'Preparing file…')}</p>}
    {online && category !== 'offline' && remote.isError ? <div role="alert"><p>{T('Biblioteca nu a putut fi încărcată.', 'Не удалось загрузить медиатеку.', 'Could not load your library.')}</p><button type="button" onClick={() => void remote.refetch()}>{T('Încearcă din nou', 'Повторить', 'Retry')}</button></div> : <>
    <div className="exmedia-grid">{files.map((file) => <MediaTile key={file.id} file={file} selected={selected.has(file.id)} selecting={selecting} saved={offlineIds.has(file.id)} T={T} open={() => void open(file)} choose={() => setSelected((old) => { const next = new Set(old); if (next.has(file.id)) next.delete(file.id); else if (next.size < 30) next.add(file.id); return next; })} menu={() => setAction(file)} />)}</div>
    {!files.length && <div className="exmedia-empty"><Grid2X2 /><strong>{remote.isLoading && online && category !== 'offline' ? T('Se încarcă…', 'Загрузка…', 'Loading…') : T('Niciun fișier în această categorie', 'В этой категории нет файлов', 'No files in this category')}</strong><p>{category === 'offline' || !online ? T('Alege „Salvează offline” pentru a păstra un original pe acest dispozitiv.', 'Выбери «Сохранить офлайн», чтобы оставить оригинал на устройстве.', 'Choose “Save offline” to keep an original on this device.') : T('Imaginile, videoclipurile, muzica și documentele tale apar aici automat.', 'Твои изображения, видео, музыка и документы появятся здесь автоматически.', 'Your images, videos, music and documents appear here automatically.')}</p></div>}
    {online && category !== 'offline' && remote.hasNextPage && <button type="button" className="exmedia-more" disabled={remote.isFetchingNextPage} onClick={() => void remote.fetchNextPage()}>{T('Încarcă mai multe', 'Загрузить ещё', 'Load more')}</button>}</>}
    {action && <div className="exmedia-shade" onClick={() => setAction(null)}><div className="exmedia-menu" role="dialog" aria-modal="true" aria-label={action.name} onClick={(e) => e.stopPropagation()}><header><strong>{action.name}</strong><button type="button" aria-label={T('Închide opțiunile', 'Закрыть действия', 'Close options')} onClick={() => setAction(null)}><X /></button></header>
      <button type="button" onClick={() => void open(action)}><FileIcon />{T('Deschide', 'Открыть', 'Open')}</button><button type="button" onClick={() => void download(action)}><Download />{T('Descarcă originalul', 'Скачать оригинал', 'Download original')}</button>
      <button type="button" disabled={busy || !online || !owner} onClick={() => void saveOffline(action)}><Download />{T('Salvează offline', 'Сохранить офлайн', 'Save offline')}</button>
      {offlineIds.has(action.id) && <button type="button" onClick={() => void eraseLocal(action)}><Trash2 />{T('Elimină doar copia offline', 'Удалить только локальную копию', 'Remove offline copy only')}</button>}
      <button type="button" onClick={() => void share(action)}><Share2 />{T('Distribuie', 'Поделиться', 'Share')}</button><button type="button" disabled={!online} onClick={() => { setRename(action); setName(action.name); setAction(null); }}><Pencil />{T('Redenumește', 'Переименовать', 'Rename')}</button>
      <button type="button" disabled={!online || mutation.isPending} onClick={() => { mutation.mutate({ data: { ids: [action.id], favorite: !action.favorite, remove: false } }); setAction(null); }}><Heart />{action.favorite ? T('Elimină din favorite', 'Убрать из избранного', 'Remove from favorites') : T('Adaugă la favorite', 'Добавить в избранное', 'Add to favorites')}</button>
      <button type="button" onClick={() => { setInfo(action); setAction(null); }}><Info />{T('Informații despre fișier', 'Информация о файле', 'File information')}</button>{action.chat_id && <button type="button" disabled={!online} onClick={() => onChat(action.chat_id!)}><MessageSquare />{T('Deschide conversația originală', 'Открыть исходный чат', 'Open original conversation')}</button>}
      <button type="button" disabled={!online} data-danger="true" onClick={() => { setRemove([action]); setAction(null); }}><Trash2 />{T('Șterge definitiv', 'Удалить навсегда', 'Delete permanently')}</button></div></div>}
    {(rename || info || remove) && <div className="exmedia-shade"><div className="exmedia-menu" role="dialog" aria-modal="true" aria-label={T('Administrare fișier', 'Управление файлом', 'Manage file')}><header><strong>{rename ? T('Redenumește', 'Переименовать', 'Rename') : info ? T('Informații despre fișier', 'Информация о файле', 'File information') : T('Ștergi definitiv?', 'Удалить навсегда?', 'Delete permanently?')}</strong><button type="button" aria-label={T('Anulează', 'Отмена', 'Cancel')} onClick={() => { setRename(null); setInfo(null); setRemove(null); }}><X /></button></header>
      {rename && <form onSubmit={(e) => { e.preventDefault(); mutation.mutate({ data: { ids: [rename.id], name, remove: false } }); }}><input aria-label={T('Numele fișierului', 'Имя файла', 'File name')} value={name} maxLength={120} onChange={(e) => setName(e.currentTarget.value)} /><button type="submit" disabled={!name.trim() || mutation.isPending}>{T('Salvează numele', 'Сохранить имя', 'Save name')}</button></form>}
      {info && <dl><dt>{T('Nume', 'Имя', 'Name')}</dt><dd>{info.name}</dd><dt>{T('Format', 'Формат', 'Format')}</dt><dd>{info.mime}</dd><dt>{T('Dimensiune', 'Размер', 'Size')}</dt><dd>{mediaSize(info.size_bytes)}</dd><dt>{T('Creat', 'Создан', 'Created')}</dt><dd>{new Date(info.created_at).toLocaleString()}</dd><dt>{T('Stocare', 'Хранение', 'Storage')}</dt><dd>{T('Privată · contul tău', 'Личная · твой аккаунт', 'Private · your account')}</dd></dl>}
      {remove && <><p>{T(`Ștergi ${remove.length} fișiere originale din cont, pe toate dispozitivele? Textul conversațiilor rămâne. Copiile offline de pe alte dispozitive rămân până le elimini acolo.`, `Удалить ${remove.length} оригинальных файлов из аккаунта на всех устройствах? Текст чатов останется. Локальные копии на других устройствах нужно удалить там.`, `Delete ${remove.length} original files from your account on all devices? Chat text stays. Offline copies on other devices must be removed there.`)}</p><button type="button" data-danger="true" disabled={mutation.isPending} onClick={() => { mutation.mutate({ data: { ids: remove.map((f) => f.id), remove: true } }); }}>{T('Confirmă ștergerea definitivă', 'Подтвердить удаление навсегда', 'Confirm permanent deletion')}</button></>}
    </div></div>}
    {viewer && <><MediaViewer file={viewer.file} url={viewer.url} blob={viewer.blob} T={T} close={closeViewer} {...(files.filter((f) => f.category === 'images').indexOf(viewer.file) > 0 ? { previous: () => { const pics = files.filter((f) => f.category === 'images'); const f = pics[pics.findIndex((f) => f.id === viewer.file.id) - 1]; if (f) void open(f); } } : {})} {...(files.filter((f) => f.category === 'images').some((f, i, arr) => f.id === viewer.file.id && i < arr.length - 1) ? { next: () => { const pics = files.filter((f) => f.category === 'images'); const f = pics[pics.findIndex((f) => f.id === viewer.file.id) + 1]; if (f) void open(f); } } : {})} />
      <div className="exmedia-view-actions"><button type="button" onClick={() => void download(viewer.file)}><Download />{T('Descarcă originalul', 'Скачать оригинал', 'Download original')}</button>{viewer.blob ? <button type="button" onClick={() => { const file = new File([viewer.blob!], viewer.file.name, { type: viewer.file.mime }); if (window.__exaiOfflineSend) { void mediaBytes(viewer.blob!, file.name).then((m) => offline({ op: 'share', file: m })).catch(problem); return; } if (navigator.canShare?.({ files: [file] })) void navigator.share({ files: [file], title: file.name }).catch((e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) problem(); }); else { const a = document.createElement('a'); a.href = viewer.url; a.download = file.name; a.click(); } }}><Share2 />{T('Distribuie fișierul', 'Поделиться файлом', 'Share file')}</button> : <button type="button" onClick={() => void share(viewer.file)}><Share2 />{T('Pregătește distribuirea', 'Подготовить отправку', 'Prepare sharing')}</button>}</div></>}
  </section>;
}
