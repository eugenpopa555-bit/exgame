import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { bootProgress } from '@/lib/boot-progress';

export function AppLoadingScreen({ ready = false, onComplete }: { ready?: boolean; onComplete?: () => void }) {
  const { lang } = useI18n();
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - started), 80);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!ready) return;
    setFinished(true);
    const timer = window.setTimeout(() => onComplete?.(), 350);
    return () => window.clearTimeout(timer);
  }, [ready, onComplete]);
  const progress = bootProgress(elapsed, finished);
  return <section className="app-loading" aria-label={lang === 'ru' ? 'Загрузка EX GAME' : 'Se încarcă EX GAME'} aria-busy={!finished}>
    <div className="app-loading-grid" aria-hidden="true" />
    <div className="app-loading-brand">
      <span className="app-loading-kicker">FREE FIRE COMMUNITY</span>
      <h1 className="app-loading-wordmark"><span>EX</span> GAME</h1>
      <div className="app-loading-energy" aria-hidden="true"><i /><i /><i /></div>
    </div>
    <div className="app-loading-bottom">
      <div className="flex items-end justify-between gap-4">
        <div><p className="text-sm font-semibold text-foreground">{finished ? (lang === 'ru' ? 'Готово' : 'Gata') : (lang === 'ru' ? 'Подготовка…' : 'Se pregătește…')}</p><p className="mt-1 text-xs text-muted-foreground">{Math.floor(elapsed / 1000)} {lang === 'ru' ? 'сек.' : 'sec.'}</p></div>
        <span className="font-display text-2xl text-foreground tabular-nums">{progress}<small className="ml-1 text-sm text-muted-foreground">%</small></span>
      </div>
      <progress className="app-loading-progress" value={progress} max={100} aria-label={lang === 'ru' ? 'Подготовка приложения' : 'Pregătirea aplicației'} />
      <p className="mt-3 text-center text-[10px] uppercase text-muted-foreground">{lang === 'ru' ? 'Оценка загрузки' : 'Progres estimat'}</p>
    </div>
  </section>;
}

export function AppStartup() {
  const { ready } = useAuth();
  const [complete, setComplete] = useState(false);
  const finish = useCallback(() => setComplete(true), []);
  if (complete) return null;
  return <AppLoadingScreen ready={ready} onComplete={finish} />;
}