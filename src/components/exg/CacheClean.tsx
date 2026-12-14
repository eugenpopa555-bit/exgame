import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { Check, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGamePath } from '@/lib/feedback';
import { chisinauDay } from '@/lib/missions';
import { useEntryCover } from '@/lib/perf-engine';
import { cacheCleanDue, cacheSize, clearAppCache, formatBytes, readCacheCleanDay, saveCacheCleanDay } from '@/lib/app-cache';
import { Button } from '@/components/ui/button';

const MIN_CLEAN_MS = 900;

/** The cleaning page: one button removes temporary files; the account and saved settings stay. */
export function CacheCleanScreen({ onClose }: { onClose: () => void }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const [size, setSize] = useState<number | null>(null);
  const [state, setState] = useState<'ask' | 'cleaning' | 'done'>('ask');
  const [freed, setFreed] = useState<number | null>(null);
  useEntryCover(true);
  useEffect(() => { let live = true; void cacheSize().then((bytes) => { if (live) setSize(bytes); }); return () => { live = false; }; }, []);
  const clean = async () => {
    if (state !== 'ask') return;
    setState('cleaning');
    const [result] = await Promise.all([clearAppCache(client).catch(() => null), new Promise((done) => window.setTimeout(done, MIN_CLEAN_MS))]);
    setFreed(result);
    setState('done');
  };
  if (typeof document === 'undefined') return null;
  return createPortal(<div className="cc-gate" role="dialog" aria-modal="true" aria-label={L('Curăță memoria', 'Очистка памяти')}>
    <div className="cc-card">
      <span className="cc-orb" data-state={state} aria-hidden="true">{state === 'done' ? <Check /> : <Sparkles />}</span>
      <h1 className="cc-title">{state === 'done' ? L('Memoria e curată', 'Память очищена') : L('Curăță memoria', 'Очисти память')}</h1>
      <p className="cc-text">{state === 'done'
        ? (freed !== null && freed > 0 ? `${L('Am eliberat', 'Освобождено')} ${formatBytes(freed)}.` : L('Fișierele temporare au fost șterse.', 'Временные файлы удалены.'))
        : L('Șterge fișierele temporare ca aplicația să meargă repede și fără erori. Contul și setările tale rămân.', 'Удали временные файлы, чтобы приложение работало быстро и без ошибок. Аккаунт и настройки останутся.')}</p>
      {state !== 'done' && size !== null && size > 0 && <p className="cc-size">{L('Fișiere temporare', 'Временные файлы')}: <b>{formatBytes(size)}</b></p>}
      {state === 'cleaning' && <span className="cc-bar" role="progressbar" aria-label={L('Se curăță', 'Очистка')}><i /></span>}
      {state === 'ask' && <button type="button" className="cc-button" onClick={() => void clean()}>{L('CURĂȚĂ ACUM', 'ОЧИСТИТЬ')}</button>}
      {state === 'ask' && <button type="button" className="cc-skip" onClick={onClose}>{L('Sari peste', 'Пропустить')}</button>}
      {state === 'done' && <button type="button" className="cc-button" onClick={onClose}>{L('CONTINUĂ', 'ДАЛЕЕ')}</button>}
    </div>
  </div>, document.body);
}

/** Offered at the first entry of each day on this device, before the other entry screens. */
export function CacheCleanGate() {
  const { userId, ready } = useAuth();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready || !userId || open || inGame) return;
    const day = chisinauDay();
    if (!cacheCleanDue(readCacheCleanDay(), day)) return;
    saveCacheCleanDay(day);
    setOpen(true);
  }, [ready, userId, open, inGame]);
  useEffect(() => { if (!userId) setOpen(false); }, [userId]);
  return open && userId ? <CacheCleanScreen onClose={() => setOpen(false)} /> : null;
}

/** Settings row that opens the same page at any time. */
export function CacheCleanSetting() {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  return <div className="flex items-center justify-between px-5 py-3 text-sm">
    {lang === 'ru' ? 'Очистка памяти' : 'Curăță memoria'}
    <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{lang === 'ru' ? 'Открыть' : 'Deschide'}</Button>
    {open && <CacheCleanScreen onClose={() => setOpen(false)} />}
  </div>;
}
