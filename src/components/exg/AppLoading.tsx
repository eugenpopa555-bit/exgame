import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { bootProgress } from '@/lib/boot-progress';
import { useEntryCover } from '@/lib/perf-engine';

/** Entry: only the EX GAME name and the bar at the bottom, no decoration, so the app appears as fast as possible. */
export function AppLoadingScreen({ ready = false, onComplete }: { ready?: boolean; onComplete?: () => void }) {
  const { lang } = useI18n();
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - started), 120);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!ready) return;
    setFinished(true);
    const timer = window.setTimeout(() => onComplete?.(), 140);
    return () => window.clearTimeout(timer);
  }, [ready, onComplete]);
  const progress = bootProgress(elapsed, finished);
  return <section className="app-loading" aria-label={lang === 'ru' ? 'Загрузка EX GAME' : 'Se încarcă EX GAME'} aria-busy={!finished}>
    <h1 className="app-loading-wordmark"><span>EX</span> GAME</h1>
    <div className="app-loading-bottom">
      <progress className="app-loading-progress" value={progress} max={100} aria-label={lang === 'ru' ? 'Подготовка приложения' : 'Pregătirea aplicației'} />
    </div>
  </section>;
}

export function AppStartup() {
  const { ready } = useAuth();
  const [complete, setComplete] = useState(false);
  const finish = useCallback(() => setComplete(true), []);
  useEntryCover(!complete);
  if (complete) return null;
  return <AppLoadingScreen ready={ready} onComplete={finish} />;
}
