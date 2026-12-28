import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Cpu, Download, File as FileIcon, FileText, HardDrive, Image, LayoutGrid, Map as MapIcon, MessageSquare, Music, Pause, Play, RefreshCw, Route, Trash2, Video, Wifi, X } from 'lucide-react';
import { toast } from 'sonner';
import { exaiDownloadCatalog, exaiDownloadTicket } from '@/lib/exai-downloads.functions';
import { durationText, etaSeconds, mediaKind, modelFit, needsUpdate, networkTypeKnown, percent, sizeText, storageShare, type DownloadKind, type DownloadPackage, type DownloadTask } from '@/lib/exai-downloads';
import { connectionType, downloads, nativeSend } from '@/lib/exai-download-engine';
import { localMediaList } from '@/lib/exai-media-local';
import { offline } from '@/lib/exai-offline';
import type { MediaFile } from '@/lib/exai-media';
import type { Words } from './GuestAi';

type Pkg = Omit<DownloadPackage, 'key'>;
type Row = { key: string; kind: DownloadKind; title: string; bytes: number; pkg?: Pkg; task?: DownloadTask; media?: MediaFile };
const ICON = { map: MapIcon, route: Route, model: Cpu, photo: Image, video: Video, document: FileText, audio: Music, other: FileIcon } as const;
const noStore = () => () => {};
const noTasks: DownloadTask[] = [];

/** Universal downloads page. Every figure comes from the device or from the owner's storage; nothing is simulated. */
export function DownloadsCenter({ T, owner, lang }: { T: Words; owner: string; lang: 'ro' | 'ru' | 'en' }) {
  const catalogFn = useServerFn(exaiDownloadCatalog), ticketFn = useServerFn(exaiDownloadTicket); const client = useQueryClient();
  const tasks = useSyncExternalStore(owner ? downloads.subscribe : noStore, downloads.snapshot, () => noTasks);
  const [ready, setReady] = useState(false), [category, setCategory] = useState<'all' | DownloadKind>('all'), [online, setOnline] = useState(true);
  const [picked, setPicked] = useState(new Set<string>()), [confirm, setConfirm] = useState<Row[] | null>(null), [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const changed = () => setOnline(navigator.onLine); changed(); window.addEventListener('online', changed); window.addEventListener('offline', changed); return () => { window.removeEventListener('online', changed); window.removeEventListener('offline', changed); }; }, []);
  useEffect(() => { if (!owner) return; let live = true; void downloads.init(owner, (id) => ticketFn({ data: { id } })).then(() => { if (live) setReady(true); }); return () => { live = false; }; }, [owner, ticketFn]);
  const active = tasks.some((t) => t.state === 'downloading');
  useEffect(() => { if (!active) return; const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, [active]);
  const catalog = useQuery({ queryKey: ['exai-downloads-catalog'], enabled: online, queryFn: () => catalogFn(), staleTime: 5 * 60_000, retry: 1 });
  const locals = useQuery({ queryKey: ['exai-media-local', owner], queryFn: () => localMediaList(owner), enabled: !!owner });
  const installed = tasks.filter((t) => t.state === 'installed').length;
  const space = useQuery({ queryKey: ['exai-downloads-space', owner, ready, installed, tasks.length, locals.data?.length ?? 0], enabled: ready, queryFn: () => downloads.space() });
  const llm = useQuery({ queryKey: ['exai-llm', ready, installed], enabled: ready && downloads.native, queryFn: async () => { try { const r = await nativeSend({ op: 'llm-info' }) as { llm?: boolean; active?: string } | null; return r?.llm ? { active: r.active ?? '' } : null; } catch { return null; } } });
  const name = (t: { ro: string; ru: string; en: string }) => t[lang];
  const rows = useMemo(() => {
    const byId = new Map(tasks.map((t) => [t.id, t])); const out: Row[] = [];
    for (const p of catalog.data?.packages ?? []) { const task = byId.get(p.id); byId.delete(p.id); out.push({ key: `p:${p.id}`, kind: p.kind, title: name(p.title), bytes: p.bytes, pkg: p, ...(task ? { task } : {}) }); }
    for (const t of byId.values()) out.push({ key: `p:${t.id}`, kind: t.kind, title: name(t.title), bytes: t.bytes, task: t });
    for (const m of locals.data ?? []) out.push({ key: `m:${m.id}`, kind: mediaKind(m.category), title: m.name, bytes: m.size_bytes, media: m });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, catalog.data, locals.data, lang]);
  const shown = rows.filter((r) => category === 'all' || r.kind === category);
  const share = storageShare([...tasks.filter((t) => t.done > 0).map((t) => ({ kind: t.kind, bytes: t.done })), ...(locals.data ?? []).map((m) => ({ kind: mediaKind(m.category), bytes: m.size_bytes }))]);
  const known = share.maps + share.models + share.files, used = Math.max(space.data?.used ?? known, known), free = space.data?.free ?? null, whole = free === null ? used : used + free;
  const part = (n: number) => whole > 0 ? `${Math.max(n > 0 ? 1.5 : 0, n / whole * 100)}%` : '0%';
  const netKnown = networkTypeKnown(connectionType()); const settings = downloads.settings;
  const removable = (r: Row) => !!r.media || (!!r.task && r.task.state !== 'downloading' && r.task.state !== 'verifying');
  const erase = async (list: Row[]) => {
    setBusy(true);
    try { for (const r of list) { if (r.media) await offline({ op: 'delete', owner, id: `media-${r.media.id}` }); else if (r.task) { if (llm.data?.active === r.task.id) await nativeSend({ op: 'llm-release' }); await downloads.remove(r.task.id); } }
      await client.invalidateQueries({ queryKey: ['exai-media-local', owner] }); await client.invalidateQueries({ queryKey: ['exai-llm'] }); setPicked(new Set()); toast.success(T('Șters de pe acest dispozitiv.', 'Удалено с этого устройства.', 'Removed from this device.')); }
    catch { toast.error(T('Nu s-a putut șterge. Încearcă din nou.', 'Не удалось удалить. Повтори.', 'Could not remove. Try again.')); }
    finally { setBusy(false); setConfirm(null); }
  };
  const activate = async (t: DownloadTask) => {
    setBusy(true);
    try { const r = await nativeSend({ op: 'llm-activate', id: t.id }) as { ok?: boolean } | null; if (!r?.ok) throw new Error('load');
      toast.success(T('Model verificat și activat pe acest telefon.', 'Модель проверена и включена на этом телефоне.', 'Model verified and active on this phone.')); }
    catch { toast.error(T('Modelul nu a putut fi pornit pe acest telefon (memorie insuficientă sau fișier incompatibil).', 'Модель не запустилась на этом телефоне (мало памяти или несовместимый файл).', 'The model could not start on this phone (not enough memory or incompatible file).')); }
    finally { setBusy(false); await client.invalidateQueries({ queryKey: ['exai-llm'] }); }
  };
  const stateText = (t: DownloadTask) => t.state === 'queued' ? T('În așteptare', 'В очереди', 'Queued') : t.state === 'waiting' ? (online ? T('Așteaptă rețeaua permisă', 'Ждёт разрешённую сеть', 'Waiting for an allowed network') : T('Așteaptă internetul', 'Ждёт интернет', 'Waiting for internet'))
    : t.state === 'downloading' ? T('Se descarcă', 'Загружается', 'Downloading') : t.state === 'paused' ? T('În pauză', 'Пауза', 'Paused') : t.state === 'verifying' ? T('Se verifică integritatea', 'Проверка целостности', 'Verifying integrity') : t.state === 'installed' ? T('Instalat · verificat', 'Установлено · проверено', 'Installed · verified')
    : t.error === 'integrity' ? T('Fișier deteriorat — a fost șters, descarcă din nou', 'Файл повреждён — удалён, скачай заново', 'Corrupted file — removed, download again') : t.error === 'space' ? T('Spațiu insuficient pe dispozitiv', 'Недостаточно места', 'Not enough space on the device') : t.error === 'gone' ? T('Pachetul nu mai este disponibil', 'Пакет больше недоступен', 'The package is no longer available') : t.error === 'storage' ? T('Stocarea locală nu este disponibilă', 'Локальное хранилище недоступно', 'Local storage is unavailable') : T('Conexiune întreruptă', 'Соединение прервано', 'Connection interrupted');
  const cats: ['all' | DownloadKind, string, typeof LayoutGrid][] = [['all', T('Toate descărcările', 'Все загрузки', 'All downloads'), LayoutGrid], ['map', T('Hărți offline', 'Офлайн-карты', 'Offline maps'), MapIcon], ['route', T('Trasee GPS offline', 'Офлайн-маршруты GPS', 'Offline GPS routes'), Route], ['model', T('Modele AI offline', 'Офлайн-модели ИИ', 'Offline AI models'), Cpu], ['photo', T('Fotografii', 'Фотографии', 'Photos'), Image], ['video', T('Videoclipuri', 'Видео', 'Videos'), Video], ['document', T('Documente și PDF', 'Документы и PDF', 'Documents and PDF'), FileText], ['audio', T('Fișiere audio', 'Аудио', 'Audio files'), Music], ['other', T('Alte fișiere', 'Другие файлы', 'Other files'), FileIcon]];
  const emptyText = !online ? T('Fără internet se văd doar fișierele deja aflate pe acest dispozitiv.', 'Без интернета видны только файлы на этом устройстве.', 'Without internet only files already on this device are shown.')
    : category === 'map' || category === 'route' || category === 'model' || category === 'all' ? (catalog.data && !catalog.data.configured ? T('Legătura de descărcare cu spațiul de stocare nu este încă configurată de administrator.', 'Администратор ещё не настроил загрузку из хранилища.', 'The administrator has not configured downloads from storage yet.') : catalog.data && !catalog.data.available ? T('Lista de pachete nu a putut fi citită acum. Încearcă mai târziu.', 'Список пакетов сейчас недоступен. Повтори позже.', 'The package list could not be read now. Try later.') : catalog.isError ? T('Lista de pachete nu a putut fi citită. Verifică internetul.', 'Список пакетов не загрузился. Проверь интернет.', 'The package list could not be loaded. Check your connection.') : T('Niciun pachet nu este publicat încă în această categorie.', 'В этой категории пока нет опубликованных пакетов.', 'No package is published in this category yet.'))
    : T('Fișierele salvate offline din Biblioteca media apar aici automat.', 'Файлы, сохранённые офлайн в медиатеке, появляются здесь автоматически.', 'Files saved offline from the Media library appear here automatically.');
  return <section className="exmedia exdl" aria-label={T('Centrul de descărcări', 'Центр загрузок', 'Downloads centre')}>
    <div className="exdl-storage" aria-label={T('Memoria dispozitivului', 'Память устройства', 'Device storage')}>
      <div className="exdl-storage-head"><HardDrive aria-hidden="true" /><div><strong>{free === null ? T('Spațiu disponibil: necunoscut pe acest dispozitiv', 'Свободно: неизвестно на этом устройстве', 'Free space: unknown on this device') : `${T('Disponibil', 'Свободно', 'Available')}: ${sizeText(free)}`}</strong><small>{`${T('Ocupat de EX AI', 'Занято EX AI', 'Used by EX AI')}: ${sizeText(used)}`}</small></div></div>
      <div className="exdl-bar" role="img" aria-label={`${T('Hărți', 'Карты', 'Maps')} ${sizeText(share.maps)}, ${T('Modele AI', 'Модели ИИ', 'AI models')} ${sizeText(share.models)}, ${T('Documente și alte fișiere', 'Документы и другие файлы', 'Documents and other files')} ${sizeText(share.files)}`}>
        <span data-part="maps" style={{ width: part(share.maps) }} /><span data-part="models" style={{ width: part(share.models) }} /><span data-part="files" style={{ width: part(share.files) }} /><span data-part="app" style={{ width: part(used - known) }} /></div>
      <ul className="exdl-legend"><li data-part="maps">{T('Hărți', 'Карты', 'Maps')} · {sizeText(share.maps)}</li><li data-part="models">{T('Modele AI', 'Модели ИИ', 'AI models')} · {sizeText(share.models)}</li><li data-part="files">{T('Documente și alte fișiere', 'Документы и другое', 'Documents and other files')} · {sizeText(share.files)}</li><li data-part="app">{T('Restul EX AI', 'Остальное EX AI', 'Rest of EX AI')} · {sizeText(Math.max(0, used - known))}</li></ul>
      {!downloads.native && ready && <p className="exdl-note">{downloads.supported ? T('În browser, spațiul este o estimare, iar sistemul poate elibera fișierele dacă memoria se umple. Descărcarea merge doar cât pagina este deschisă.', 'В браузере место — оценка, а система может удалить файлы при нехватке памяти. Загрузка идёт только при открытой странице.', 'In a browser the space is an estimate and the system may clear files when storage runs low. Downloads run only while the page is open.') : T('Acest browser nu permite fișiere mari locale (de exemplu în modul privat). Folosește aplicația sau o fereastră normală.', 'Этот браузер не разрешает большие локальные файлы (например, в приватном режиме).', 'This browser does not allow large local files (for example in private mode). Use the app or a normal window.')}</p>}
    </div>
    <div className="exdl-settings">
      <label className="exdl-switch" data-off={!netKnown}><Wifi aria-hidden="true" /><span>{T('Doar prin Wi-Fi', 'Только по Wi-Fi', 'Wi-Fi only')}{!netKnown && <small>{T('Acest dispozitiv nu spune tipul rețelei', 'Это устройство не сообщает тип сети', 'This device does not report the network type')}</small>}</span>
        <input type="checkbox" role="switch" disabled={!netKnown} checked={netKnown && settings.wifiOnly} onChange={(e) => downloads.setSettings({ ...settings, wifiOnly: e.currentTarget.checked })} /></label>
      <div className="exdl-parallel" role="group" aria-label={T('Descărcări simultane', 'Одновременные загрузки', 'Simultaneous downloads')}><span>{T('Simultan', 'Одновременно', 'At once')}</span>{[1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={settings.parallel === n} onClick={() => downloads.setSettings({ ...settings, parallel: n })}>{n}</button>)}</div>
    </div>
    <nav className="exmedia-categories" aria-label={T('Categorii de descărcări', 'Категории загрузок', 'Download categories')}>{cats.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}><Icon aria-hidden="true" /><span>{label}</span></button>)}</nav>
    {picked.size > 0 && <div className="exdl-picked"><span>{picked.size} {T('selectate', 'выбрано', 'selected')}</span><button type="button" onClick={() => setPicked(new Set())}>{T('Renunță', 'Отмена', 'Cancel')}</button><button type="button" data-danger="true" onClick={() => setConfirm(rows.filter((r) => picked.has(r.key)))}><Trash2 aria-hidden="true" />{T('Șterge selectate', 'Удалить выбранные', 'Delete selected')}</button></div>}
    <ul className="exdl-list">{shown.map((r) => {
      const t = r.task, Icon = ICON[r.kind], update = !!r.pkg && needsUpdate(t, { ...r.pkg, key: '' }), speed = t?.state === 'downloading' ? downloads.speed(t.id) : 0, eta = t ? etaSeconds(t.bytes, t.done, speed) : null;
      const model = r.kind === 'model', ram = r.pkg?.ram_mb ?? t?.ram_mb, fit = model ? modelFit(ram, (navigator as unknown as { deviceMemory?: number }).deviceMemory) : 'unknown', isActive = !!t && llm.data?.active === t.id;
      const meta = [r.pkg?.region ?? t?.region, r.pkg?.family ?? t?.family, (r.pkg?.version ?? t?.version) ? `v${r.pkg?.version ?? t?.version}` : '', r.pkg?.license ?? t?.license].filter(Boolean).join(' · ');
      return <li key={r.key} className="exdl-item" data-state={t?.state ?? (r.media ? 'installed' : 'none')}>
        <div className="exdl-row">
          {removable(r) ? <button type="button" className="exdl-icon" role="checkbox" aria-checked={picked.has(r.key)} aria-label={`${T('Selectează', 'Выбрать', 'Select')} ${r.title}`} onClick={() => setPicked((old) => { const n = new Set(old); if (n.has(r.key)) n.delete(r.key); else n.add(r.key); return n; })}>{picked.has(r.key) ? <Check /> : <Icon />}</button> : <span className="exdl-icon"><Icon aria-hidden="true" /></span>}
          <div className="exdl-text"><strong title={r.title}>{r.title}</strong>
            {meta && <small>{meta}</small>}
            <small>{t && t.state !== 'installed' ? `${sizeText(t.done)} / ${sizeText(t.bytes)} · ${percent(t.bytes, t.done)}%` : sizeText(r.bytes)}{t?.state === 'downloading' && speed > 0 ? ` · ${sizeText(Math.round(speed))}/s` : ''}{eta !== null ? ` · ${T('rămas', 'осталось', 'left')} ${durationText(eta)}` : ''}</small>
            <small className="exdl-state">{t ? stateText(t) : r.media ? T('Pe acest dispozitiv · din Biblioteca media', 'На этом устройстве · из медиатеки', 'On this device · from the Media library') : T('Nedescărcat', 'Не загружено', 'Not downloaded')}{update ? ` · ${T('versiune nouă', 'новая версия', 'new version')} v${r.pkg?.version}` : ''}{isActive ? ` · ${T('activ', 'активна', 'active')}` : ''}</small>
          </div>
        </div>
        {t && t.state !== 'installed' && <div className="exdl-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(t.bytes, t.done)} aria-label={`${r.title}: ${percent(t.bytes, t.done)}%`}><span style={{ width: `${percent(t.bytes, t.done)}%` }} /></div>}
        {model && <p className="exdl-note">{`${T('RAM recomandat', 'Рекомендуемая ОЗУ', 'Recommended RAM')}: ${ram ? `${(ram / 1024).toFixed(ram % 1024 ? 1 : 0)} GB` : '—'} · ${fit === 'ok' ? T('compatibil cu acest dispozitiv', 'совместима с этим устройством', 'compatible with this device') : fit === 'low' ? T('memorie probabil insuficientă pe acest dispozitiv', 'на этом устройстве, вероятно, мало памяти', 'this device probably has too little memory') : T('compatibilitatea se confirmă la activare', 'совместимость проверяется при включении', 'compatibility is confirmed at activation')}`}{!llm.data && ` · ${T('Activarea cere aplicația Android EX AI 3.0 (motor local); în browser și pe iPhone nu este disponibilă.', 'Включение требует Android-приложение EX AI 3.0 (локальный движок); в браузере и на iPhone недоступно.', 'Activation needs the EX AI Android app 3.0 (local engine); it is not available in a browser or on iPhone.')}`}</p>}
        <div className="exdl-actions">
          {r.pkg && !t && <button type="button" disabled={!online || !downloads.supported || !ready} onClick={() => downloads.enqueue(r.pkg as Pkg)}><Download aria-hidden="true" />{T('Descarcă', 'Скачать', 'Download')}</button>}
          {t && (t.state === 'downloading' || t.state === 'queued' || t.state === 'waiting') && <button type="button" onClick={() => downloads.pause(t.id)}><Pause aria-hidden="true" />{T('Pauză', 'Пауза', 'Pause')}</button>}
          {t && (t.state === 'paused' || t.state === 'failed') && <button type="button" onClick={() => downloads.resume(t.id)}><Play aria-hidden="true" />{t.state === 'failed' ? T('Încearcă din nou', 'Повторить', 'Try again') : T('Reia', 'Продолжить', 'Resume')}</button>}
          {t && t.state !== 'installed' && <button type="button" onClick={() => void downloads.remove(t.id)}><X aria-hidden="true" />{T('Anulează', 'Отменить', 'Cancel')}</button>}
          {update && r.pkg && <button type="button" disabled={!online || busy} onClick={() => void downloads.update(r.pkg as Pkg)}><RefreshCw aria-hidden="true" />{T('Actualizează', 'Обновить', 'Update')}</button>}
          {model && t?.state === 'installed' && llm.data && !isActive && <button type="button" disabled={busy} onClick={() => void activate(t)}><Cpu aria-hidden="true" />{T('Activează', 'Включить', 'Activate')}</button>}
          {model && isActive && <button type="button" onClick={() => void nativeSend({ op: 'open', ai: true })}><MessageSquare aria-hidden="true" />{T('Chat offline', 'Офлайн-чат', 'Offline chat')}</button>}
          {((t && t.state === 'installed') || r.media) && <button type="button" data-danger="true" disabled={busy} onClick={() => setConfirm([r])}><Trash2 aria-hidden="true" />{T('Șterge', 'Удалить', 'Delete')}</button>}
        </div>
      </li>; })}</ul>
    {!shown.length && <div className="exmedia-empty"><Download /><strong>{T('Nimic aici încă', 'Здесь пока пусто', 'Nothing here yet')}</strong><p>{emptyText}</p></div>}
    {confirm && <div className="exdl-confirm" role="alertdialog" aria-modal="true" aria-label={T('Confirmă ștergerea', 'Подтверди удаление', 'Confirm deletion')}><div>
      <strong>{confirm.length === 1 ? `${T('Ștergi', 'Удалить', 'Delete')} „${confirm[0]?.title}”?` : `${T('Ștergi', 'Удалить', 'Delete')} ${confirm.length} ${T('fișiere', 'файлов', 'files')}?`}</strong>
      <p>{T('Se șterge doar copia de pe acest dispozitiv. O poți descărca din nou.', 'Удалится только копия на этом устройстве. Можно скачать снова.', 'Only the copy on this device is removed. You can download it again.')}</p>
      <div><button type="button" onClick={() => setConfirm(null)}>{T('Renunță', 'Отмена', 'Cancel')}</button><button type="button" data-danger="true" disabled={busy} onClick={() => void erase(confirm)}>{T('Șterge', 'Удалить', 'Delete')}</button></div>
    </div></div>}
  </section>;
}
