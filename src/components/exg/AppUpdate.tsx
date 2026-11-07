import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Download } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { fetchUpdateFeed, isNewerVersion, type UpdateFeed } from '@/lib/app-update';

/**
 * Checks once per app launch whether a newer Android build exists in the public
 * releases repository. Runs only inside the native APK; silent on any failure.
 */
export function AppUpdate() {
  const { lang } = useI18n();
  const [update, setUpdate] = useState<UpdateFeed | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let live = true;
    (async () => {
      const [info, feed] = await Promise.all([App.getInfo().catch(() => null), fetchUpdateFeed()]);
      if (!live || !info || !feed) return;
      const installedCode = Number(info.build);
      if (isNewerVersion(installedCode, feed)) setUpdate(feed);
    })();
    return () => {
      live = false;
    };
  }, []);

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
