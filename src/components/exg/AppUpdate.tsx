import { useState, type ReactNode } from 'react';
import { Browser } from '@capacitor/browser';
import { Download, RefreshCw } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAppUpdate } from '@/lib/use-app-update';
import { DOWNLOAD_PATHS } from '@/lib/download-seo';

/**
 * Inside the installed Android app, an Admin-published newer build shows an update screen.
 * Normal releases can be postponed; browsers are never blocked.
 */
export function AppUpdateGate({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const check = useAppUpdate();
  const [dismissedBuild, setDismissedBuild] = useState<number | null>(null);
  const status = check.data;
  if (!status?.required || (status.canSkip && status.feed?.versionCode === dismissedBuild)) return <>{children}</>;

  const ru = lang === 'ru';
  const version = status.feed?.versionName ?? '';
  const url = encodeURI(`https://exgame.app${DOWNLOAD_PATHS[ru ? 'ru' : 'ro']}`);
  const steps = ru
    ? ['Нажми «Скачать обновление» — откроется страница exgame.app.', 'На странице нажми «Скачать для Android», открой файл Exgame.apk и выбери «Обновить».', 'Если телефон пишет «Приложение не установлено», удали старое приложение EX GAMING и установи файл ещё раз.', 'Открой EX GAMING — аккаунт и выигрыши сохраняются.']
    : ['Apasă „Descarcă update” — se deschide pagina exgame.app.', 'Pe pagină apasă „Descarcă pentru Android”, deschide fișierul Exgame.apk și alege „Actualizează”.', 'Dacă telefonul scrie „Aplicația nu a fost instalată”, șterge aplicația veche EX GAMING și instalează fișierul din nou.', 'Deschide EX GAMING — contul și câștigurile rămân.'];

  return (
    <div className="update-gate fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-background px-5 py-8" role="alertdialog" aria-modal="true" aria-labelledby="update-gate-title" aria-describedby="update-gate-description">
      <div className="update-gate-card relative w-full max-w-[360px] rounded-3xl border border-primary/40 bg-card p-6 text-center">
        <div className="update-gate-badge mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Download className="h-8 w-8" />
        </div>
        <p className="mt-4 font-display text-xs tracking-[0.3em] text-secondary">EX GAMING</p>
        <h1 id="update-gate-title" className="mt-1 font-display text-2xl text-foreground">{ru ? 'Вышло обновление' : 'A apărut un update'}</h1>
        {version && <p className="mt-2 inline-flex rounded-full border border-primary/50 bg-primary/15 px-3 py-1 text-sm font-bold text-primary">{ru ? `Версия ${version}` : `Versiunea ${version}`}</p>}
        <p id="update-gate-description" className="mt-3 text-sm text-muted-foreground">
          {status.canSkip
            ? (ru ? 'Можешь скачать новую версию сейчас или продолжить с текущей.' : 'Poți descărca versiunea nouă acum sau poți continua cu versiunea actuală.')
            : (ru ? 'Эта версия приложения устарела. Чтобы войти, установи новую.' : 'Versiunea ta de aplicație este veche. Ca să intri, instalează-o pe cea nouă.')}
        </p>
        <ol className="mt-4 space-y-2 text-left text-sm text-foreground">
          {steps.map((step, index) => (
            <li key={step} className="flex gap-3 rounded-xl border border-border bg-background/60 px-3 py-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">{index + 1}</span>
              <span className="min-w-0">{step}</span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="update-gate-cta mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-base font-bold text-primary-foreground transition-colors hover:bg-primary/90"
          onClick={() => void Browser.open({ url })}
        >
          <Download className="h-5 w-5" />
          {ru ? 'Скачать обновление' : 'Descarcă update'}{version ? ` ${version}` : ''}
        </button>
        {status.canSkip && <button
          type="button"
          className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-border bg-background/60 px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
          onClick={() => setDismissedBuild(status.feed?.versionCode ?? null)}
        >
          {ru ? 'Позже' : 'Mai târziu'}
        </button>}
        <button
          type="button"
          disabled={check.isFetching}
          className="mt-3 inline-flex items-center justify-center gap-2 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          onClick={() => void check.refetch()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${check.isFetching ? 'animate-spin' : ''}`} />
          {ru ? 'Проверить ещё раз' : 'Verifică din nou'}
        </button>
      </div>
    </div>
  );
}
