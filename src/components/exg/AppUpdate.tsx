import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Download } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { SITE_FEED_URL, fetchUpdateFeed, isNewerVersion, needsReinstall, newestFeed, type UpdateFeed } from '@/lib/app-update';
import { DOWNLOAD_PATHS } from '@/lib/download-seo';

/**
 * Checks once per app launch whether a newer Android build exists in the public
 * releases repository. Runs only inside the native APK; silent on any failure.
 */
export function AppUpdate() {
  const { lang } = useI18n();
  const [update, setUpdate] = useState<UpdateFeed | null>(null);
  const [reinstall, setReinstall] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let live = true;
    (async () => {
      const [info, released, uploaded] = await Promise.all([App.getInfo().catch(() => null), fetchUpdateFeed(), fetchUpdateFeed(SITE_FEED_URL)]);
      const feed = newestFeed([released, uploaded]);
      if (!live || !info) return;
      const installedCode = Number(info.build);
      if (needsReinstall(installedCode)) setReinstall(true);
      else if (feed && isNewerVersion(installedCode, feed)) setUpdate(feed);
    })();
    return () => {
      live = false;
    };
  }, []);

  if (reinstall) {
    const ru = lang === 'ru';
    const steps = ru
      ? ['Нажми «Скачать» и загрузи новую версию.', 'Удали старое приложение EX GAMING с телефона.', 'Открой скачанный файл и установи. Войди со своим ID и паролем — аккаунт сохраняется.']
      : ['Apasă „Descarcă” și ia versiunea nouă.', 'Dezinstalează aplicația veche EX GAMING de pe telefon.', 'Deschide fișierul descărcat și instalează. Intră cu ID-ul și parola ta — contul rămâne.'];
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-6">
        <div className="w-full max-w-[340px] rounded-2xl border border-border bg-card p-5 shadow-2xl">
          <h2 className="text-lg font-bold text-foreground">{ru ? 'Новая версия приложения' : 'Versiune nouă a aplicației'}</h2>
          <p className="mt-1 text-sm font-semibold text-primary">
            {ru ? 'Звонки, микрофон и камера работают только в новой версии.' : 'Apelurile, microfonul și camera merg doar în versiunea nouă.'}
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              onClick={() => void Browser.open({ url: encodeURI(`https://exgame.app${DOWNLOAD_PATHS[ru ? 'ru' : 'ro']}`) })}
            >
              <Download className="h-4 w-4" />
              {ru ? 'Скачать' : 'Descarcă'}
            </button>
            <button type="button" className="rounded-md px-4 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground" onClick={() => setReinstall(false)}>
              {ru ? 'Позже' : 'Mai târziu'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!update) return null;

  const title = lang === 'ru' ? 'Доступно обновление' : 'Actualizare disponibilă';
  const versionLabel = lang === 'ru' ? `Версия ${update.versionName}` : `Versiunea ${update.versionName}`;
  const updateLabel = lang === 'ru' ? 'Обновить' : 'Actualizează';
  const laterLabel = lang === 'ru' ? 'Позже' : 'Mai târziu';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-6">
      <div className="w-full max-w-[340px] rounded-2xl border border-border bg-card p-5 shadow-2xl">
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        <p className="mt-1 text-sm font-semibold text-primary">{versionLabel}</p>
        {update.changes.length > 0 && (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {update.changes.map((change, index) => (
              <li key={index}>{change}</li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            onClick={() => void Browser.open({ url: update.apkUrl })}
          >
            <Download className="h-4 w-4" />
            {updateLabel}
          </button>
          <button
            type="button"
            className="rounded-md px-4 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            onClick={() => setUpdate(null)}
          >
            {laterLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
