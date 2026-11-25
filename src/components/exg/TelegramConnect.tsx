import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useRouterState } from '@tanstack/react-router';
import { siTelegram } from 'simple-icons';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { telegramStatus, connectTelegram, disconnectTelegram } from '@/lib/telegram.functions';
import { ReadFailure } from './ReadFailure';

export function TelegramConnect({ settings = false }: { settings?: boolean }) {
  const { ready, userId, profile } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const path = useRouterState({ select: s => s.location.pathname });
  const status = useServerFn(telegramStatus);
  const connect = useServerFn(connectTelegram);
  const disconnect = useServerFn(disconnectTelegram);
  const qc = useQueryClient();
  const [dismissed, setDismissed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['telegram', userId], queryFn: () => status(), enabled: ready && !!userId, refetchInterval: link ? 3000 : false });
  useEffect(() => {
    if (!userId) return;
    const update = () => setDismissed(sessionStorage.getItem('exg-confirm-clan') === 'yes' || localStorage.getItem(`exg-telegram-dismiss:${userId}`) === 'yes');
    update();
    window.addEventListener('exg-clan-confirmed', update);
    return () => window.removeEventListener('exg-clan-confirmed', update);
  }, [userId]);
  if (!ready || !userId || !profile?.ff_uid || (!settings && (path !== '/' || dismissed || q.data?.connected || !q.isSuccess))) return null;
  if (settings && q.isError && !q.data) return <ReadFailure busy={q.isFetching} onRetry={() => q.refetch()}/>;
  if (settings && q.isPending) return <p role="status" className="px-5 py-3.5 text-sm text-muted-foreground">{ru ? 'Проверяем Telegram…' : 'Se verifică Telegram…'}</p>;
  const icon = <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-primary" role="img" aria-label="Telegram"><path fill="currentColor" d={siTelegram.path} /></svg>;
  return <section className={settings ? 'winter-telegram space-y-3 px-5 py-3.5' : 'winter-telegram winter-panel mx-auto max-w-md border-y border-border bg-card px-4 py-3'}>
    {q.isError && <ReadFailure busy={q.isFetching} onRetry={() => q.refetch()}/>}
    <div className="flex items-center gap-3">{icon}<p className="flex-1 text-sm font-semibold">{q.data?.connected ? (ru ? 'Telegram подключён' : 'Telegram conectat') : (ru ? 'Подключить Telegram' : 'Conectează Telegram')}</p>
      {!settings && <Button variant="ghost" size="icon" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => { localStorage.setItem(`exg-telegram-dismiss:${userId}`, 'yes'); setDismissed(true); }}>×</Button>}
    </div>
    {q.data?.connected ? <Button variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { await disconnect(); setLink(null); await qc.invalidateQueries({ queryKey: ['telegram', userId] }); } catch { toast.error(ru ? 'Не удалось отключить Telegram.' : 'Nu s-a putut deconecta Telegram.'); } finally { setBusy(false); } }}>{ru ? 'Отключить' : 'Deconectează'}</Button>
      : <div className="mt-2 flex flex-wrap items-center gap-2"><Button disabled={busy} onClick={async () => { setBusy(true); try { const r = await connect(); setLink(r.url); } catch { toast.error(ru ? 'Telegram временно недоступен.' : 'Telegram nu este disponibil momentan.'); } finally { setBusy(false); } }}>{busy ? '…' : ru ? 'Подключить' : 'Conectează'}</Button>
      {link && <Button asChild variant="outline"><a href={link} target="_blank" rel="noopener noreferrer">{ru ? 'Открыть Telegram →' : 'Deschide Telegram →'}</a></Button>}</div>}
  </section>;
}