import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Download, Monitor, Smartphone, Trash2, UploadCloud } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/data';
import { APK_BUCKET, APK_MAX_BYTES, APK_MIME, PC_APK_FILE, apkChannel, looksLikeApk, readApkInfo, validRelease } from '@/lib/apk-info';
import { apkReleasePublish, apkReleaseRemove, apkReleaseStatus } from '@/lib/apk-release.functions';
import { resumableUpload } from '@/lib/resumable-upload';
import { btn, btnGhost, btnSm, field } from '@/components/exg/ui';

const APP_PACKAGE = 'app.exgame.android';
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

/** Admin → APK tab: the owner uploads an Android installer and it becomes the one on the download page. */
export function ApkAdmin() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const client = useQueryClient();
  const status = useServerFn(apkReleaseStatus), publish = useServerFn(apkReleasePublish), remove = useServerFn(apkReleaseRemove);
  const current = useQuery({ queryKey: ['admin-apk'], queryFn: () => status() });
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [detected, setDetected] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [percent, setPercent] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);
  const busy = percent !== null;
  const live = current.data?.current ?? null;
  const livePc = current.data?.pc ?? null;
  const forPc = !!file && apkChannel(name) === 'pc';
  const ready = !!file && validRelease(name, Number(code));

  async function pick(next: File | null) {
    setFile(null); setDetected(false); setName(''); setCode('');
    if (!next) return;
    // Phones rename APKs or hide their type, so the file is recognised by its content, not its name.
    const head = new Uint8Array(await next.slice(0, 4).arrayBuffer().catch(() => new ArrayBuffer(0)));
    if (!looksLikeApk(head, next.size)) {
      toast.error(next.size > APK_MAX_BYTES ? (ru ? 'Файл больше 300 МБ.' : 'Fișierul are peste 300 MB.') : (ru ? 'Этот файл не APK. Выбери APK из Android Studio.' : 'Fișierul acesta nu este un APK. Alege APK-ul făcut în Android Studio.'));
      if (input.current) input.current.value = '';
      return;
    }
    const info = await readApkInfo(next);
    if (info?.packageName && info.packageName !== APP_PACKAGE) { toast.error(ru ? 'Это APK другого приложения, не EX GAMING.' : 'Acesta este APK-ul altei aplicații, nu EX GAMING.'); return; }
    setFile(next);
    if (info) { setDetected(true); setName(info.versionName); setCode(String(info.versionCode)); }
  }

  async function run() {
    if (!file || !ready) return;
    setPercent(0);
    try {
      const path = `android/${crypto.randomUUID()}.apk`;
      await resumableUpload(APK_BUCKET, path, file, APK_MIME, setPercent);
      const r = await publish({ data: { path, versionName: name.trim(), versionCode: Number(code) } });
      if (r.ok) {
        toast.success(r.channel === 'pc' ? (ru ? `Версия ${name} для BlueStacks опубликована на странице скачивания.` : `Versiunea ${name} pentru BlueStacks este publicată pe pagina de descărcare.`) : r.announced ? (ru ? `Версия ${name} опубликована. Уведомление отправлено: ${r.announced} игрокам.` : `Versiunea ${name} este publicată. Notificare trimisă la ${r.announced} jucători.`) : (ru ? `Версия ${name} опубликована. Уведомление не отправлялось.` : `Versiunea ${name} este publicată. Nu s-a trimis notificare.`));
        setFile(null); setName(''); setCode(''); setDetected(false);
        if (input.current) input.current.value = '';
        await client.invalidateQueries({ queryKey: ['admin-apk'] });
      } else if (r.error === 'older') toast.error(ru ? `На странице уже более новая сборка (${r.currentCode}).` : `Pe pagină este deja un build mai nou (${r.currentCode}).`);
      else if (r.error === 'not_apk') toast.error(ru ? 'Файл не является APK.' : 'Fișierul nu este un APK.');
      else toast.error(ru ? 'Не удалось опубликовать. Попробуй ещё раз.' : 'Nu s-a putut publica. Încearcă din nou.');
    } catch { toast.error(ru ? 'Загрузка прервалась. Попробуй ещё раз.' : 'Încărcarea s-a întrerupt. Încearcă din nou.'); }
    finally { setPercent(null); }
  }

  async function drop() {
    try { await remove({ data: { channel: 'phone' } }); toast.success(ru ? 'Удалено. Страница отдаёт встроенную версию.' : 'Șters. Pagina oferă versiunea inclusă.'); await client.invalidateQueries({ queryKey: ['admin-apk'] }); }
    catch { toast.error(ru ? 'Ошибка' : 'Eroare'); }
    finally { setRemoving(false); }
  }

  async function dropPc() {
    try { await remove({ data: { channel: 'pc' } }); toast.success(ru ? 'Версия для BlueStacks удалена.' : 'Versiunea pentru BlueStacks a fost ștearsă.'); await client.invalidateQueries({ queryKey: ['admin-apk'] }); }
    catch { toast.error(ru ? 'Ошибка' : 'Eroare'); }
  }

  return (
    <section className="glass-card space-y-4 p-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold"><Smartphone className="h-4 w-4 text-primary" />{ru ? 'Приложение Android (APK)' : 'Aplicația Android (APK)'}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {ru ? 'Загрузи APK из Android Studio — он сразу заменит прежний на странице скачивания, а старый файл удалится. Игроки со старой версией увидят обязательный экран обновления и не смогут войти, пока не установят новую версию.'
            : 'Încarcă APK-ul făcut în Android Studio: îl înlocuiește imediat pe cel de pe pagina de descărcare, iar fișierul vechi se șterge. Jucătorii cu o versiune mai veche vad ecranul de actualizare obligatorie și nu pot intra până nu instalează versiunea nouă.'}
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{ru ? 'Сейчас на странице скачивания' : 'Acum pe pagina de descărcare'}</p>
        {current.isLoading ? <p className="mt-1 text-sm text-muted-foreground">…</p>
          : current.isError ? <p className="mt-1 text-sm text-destructive">{ru ? 'Не удалось прочитать.' : 'Nu s-a putut citi.'}</p>
          : live ? <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <div className="min-w-0">
                <p className="truncate font-display text-lg">{ru ? 'Версия' : 'Versiunea'} {live.versionName} <span className="text-xs text-muted-foreground">· build {live.versionCode}</span></p>
                <p className="truncate text-xs text-muted-foreground">{mb(live.sizeBytes)} · {fmtDate(live.createdAt, lang)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a className={btnGhost} href="/Exgame.apk" download="Exgame.apk" aria-label={ru ? 'Скачать' : 'Descarcă'}><Download className="h-3.5 w-3.5" /></a>
                {!removing && <button type="button" className={btnGhost} disabled={busy} onClick={() => setRemoving(true)} aria-label={ru ? 'Удалить' : 'Șterge'}><Trash2 className="h-3.5 w-3.5" /></button>}
              </div>
            </div>
          : <p className="mt-1 text-sm">{ru ? 'Встроенная версия 1.6 (ты ещё ничего не загружал).' : 'Versiunea inclusă 1.6 (încă nu ai încărcat nimic).'}</p>}
        {removing && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="min-w-0 flex-1">{ru ? 'Удалить загруженный APK? Страница вернётся к версии 1.6.' : 'Ștergi APK-ul încărcat? Pagina revine la versiunea 1.6.'}</span>
          <button type="button" className={btnGhost} onClick={() => setRemoving(false)}>{ru ? 'Отмена' : 'Anulează'}</button>
          <button type="button" className={btnSm} onClick={() => void drop()}>{ru ? 'Да, удалить' : 'Da, șterge'}</button>
        </div>}
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground"><Monitor className="h-3.5 w-3.5" />{ru ? 'BlueStacks (компьютер)' : 'BlueStacks (calculator)'}</p>
        {livePc ? <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0">
              <p className="truncate font-display text-lg">{ru ? 'Версия' : 'Versiunea'} {livePc.versionName} <span className="text-xs text-muted-foreground">· build {livePc.versionCode}</span></p>
              <p className="truncate text-xs text-muted-foreground">{mb(livePc.sizeBytes)} · {fmtDate(livePc.createdAt, lang)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <a className={btnGhost} href="/Exgame-PC.apk" download={PC_APK_FILE} aria-label={ru ? 'Скачать версию для BlueStacks' : 'Descarcă versiunea pentru BlueStacks'}><Download className="h-3.5 w-3.5" /></a>
              <button type="button" className={btnGhost} disabled={busy} onClick={() => void dropPc()} aria-label={ru ? 'Удалить версию для BlueStacks' : 'Șterge versiunea pentru BlueStacks'}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          : <p className="mt-1 text-sm text-muted-foreground">{ru ? 'Ещё не загружено. Загрузи ниже APK с версией, которая заканчивается на «-pc» — он появится отдельной кнопкой и не заменит телефонный.' : 'Încă nu ai încărcat. Încarcă mai jos APK-ul cu versiunea terminată în „-pc”: apare ca buton separat și nu îl înlocuiește pe cel de telefon.'}</p>}
      </div>

      <div className="space-y-3">
        <input ref={input} type="file" className="sr-only" id="apk-file" disabled={busy} onChange={(e) => void pick(e.target.files?.[0] ?? null)} />
        <label htmlFor="apk-file" className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-5 text-center text-sm ${file ? 'border-primary bg-primary/10' : 'border-border'} ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <UploadCloud className="h-6 w-6 text-primary" />
          <span className="max-w-full truncate font-semibold">{file ? file.name : ru ? 'Выбрать файл APK' : 'Alege fișierul APK'}</span>
          <span className="text-xs text-muted-foreground">{file ? mb(file.size) : ru ? 'app-debug.apk из Android Studio' : 'app-debug.apk din Android Studio'}</span>
        </label>
        {file && <>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">{ru ? 'Версия' : 'Versiune'}
              <input className={field} value={name} disabled={busy} placeholder="1.8" onChange={(e) => setName(e.target.value.slice(0, 20))} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">{ru ? 'Номер сборки' : 'Număr build'}
              <input className={field} inputMode="numeric" value={code} disabled={busy} placeholder="9" onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 9))} />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            {detected ? (ru ? 'Версия прочитана из файла автоматически.' : 'Versiunea a fost citită automat din fișier.') : (ru ? 'Версию не удалось прочитать — впиши её вручную.' : 'Versiunea nu a putut fi citită: scrie-o tu.')}
            {' '}{ru ? 'Собирай APK на том же компьютере, что и раньше, иначе игрокам придётся удалить старое приложение.' : 'Construiește APK-ul pe același calculator ca până acum, altfel jucătorii trebuie să dezinstaleze aplicația veche.'}
          </p>
          {forPc && <p role="note" className="rounded-lg border border-primary/40 bg-primary/10 p-2 text-xs">{ru ? 'Это APK для BlueStacks: он появится отдельной кнопкой на странице скачивания, телефонный APK не изменится, уведомление игрокам не отправляется.' : 'Acesta este APK-ul pentru BlueStacks: apare ca buton separat pe pagina de descărcare, APK-ul de telefon rămâne neschimbat și nu se trimite notificare jucătorilor.'}</p>}
          {busy && <div className="space-y-1" role="status">
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${percent}%` }} /></div>
            <p className="text-xs text-muted-foreground">{percent! < 100 ? `${ru ? 'Загрузка' : 'Se încarcă'} ${percent}%` : ru ? 'Публикация…' : 'Se publică…'}</p>
          </div>}
          <button type="button" className={btn} disabled={!ready || busy} onClick={() => void run()}>
            {(forPc ? livePc : live) ? (ru ? 'Заменить и опубликовать' : 'Înlocuiește și publică') : ru ? 'Опубликовать' : 'Publică'}
          </button>
        </>}
      </div>
    </section>
  );
}
