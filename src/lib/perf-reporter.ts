import { useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { drainPerfSamples, restorePerfSamples } from './perf';
import { reportPerf } from './perf.functions';

/** Sends measured response times once a minute and when the app goes to the background. */
export function usePerfReporter(userId: string | null) {
  const report = useServerFn(reportPerf);
  useEffect(() => {
    if (!userId) return;
    let busy = false;
    const flush = () => {
      if (busy || !navigator.onLine) return;
      const rows = drainPerfSamples();
      if (!rows.length) return;
      busy = true;
      report({ data: { rows } }).catch(() => restorePerfSamples(rows)).finally(() => { busy = false; });
    };
    const timer = setInterval(flush, 60_000);
    const hidden = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', hidden); };
  }, [userId, report]);
}
