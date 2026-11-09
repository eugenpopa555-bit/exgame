import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** Each visible app tab owns a lease; hiding one tab cannot hide another. */
export function useAppOnline(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    const session = crypto.randomUUID();
    let stopped = false;
    let pending = Promise.resolve();
    const update = (active: boolean) => {
      pending = pending.then(async () => {
        const { error } = await supabase.rpc('touch_app_online', { _session: session, _active: active });
        if (error && !stopped) console.warn('Online status temporarily unavailable');
      }).catch(() => { /* next heartbeat retries; never interrupt gameplay */ });
    };
    const sync = () => update(document.visibilityState === 'visible');
    sync();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') update(true);
    }, 30_000);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    const hide = () => update(false);
    window.addEventListener('pagehide', hide);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('pagehide', hide);
      update(false);
    };
  }, [userId]);
}