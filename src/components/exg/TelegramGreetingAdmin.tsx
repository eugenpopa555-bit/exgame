import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { greetingAdminStatus, greetingAdminResume } from '@/lib/telegram-greeting-admin.functions';

export function TelegramGreetingAdmin() {
  const { lang } = useI18n();
  const read = useServerFn(greetingAdminStatus);
  const resume = useServerFn(greetingAdminResume);
  const state = useQuery({ queryKey: ['telegram-greeting-status'], queryFn: () => read(), refetchInterval: 30_000 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reason = state.data?.pause_reason;
  const explanation = !reason ? '' : reason.includes('402')
    ? (lang === 'ru' ? 'Проверь баланс кредитов AI.' : 'Verifică soldul creditelor AI.')
    : reason.includes('403')
      ? (lang === 'ru' ? 'Доступ к генерации запрещён; проверь разрешения сервиса.' : 'Generarea nu este permisă; verifică accesul serviciului.')
      : reason.includes('429')
        ? (lang === 'ru' ? 'Лимит запросов достигнут. Возобнови позже.' : 'Limita de cereri a fost atinsă. Reia mai târziu.')
        : (lang === 'ru' ? 'Генерация не завершена. Проверь результат перед возобновлением.' : 'Generarea nu s-a încheiat sigur. Verifică rezultatul înainte de reluare.');
  return <section className="mb-6 border-b border-border pb-5">
    <h2 className="mb-2 text-lg">{lang === 'ru' ? 'Фотографии приветствий Telegram' : 'Poze pentru urările Telegram'}</h2>
    <p className="text-sm text-muted-foreground">{lang === 'ru' ? 'Утро · День · Вечер — 09:00 · 14:00 · 21:00, Кишинёв' : 'Dimineață · Amiază · Seară — 09:00 · 14:00 · 21:00, Chișinău'}</p>
    {state.isError ? <Button variant="outline" onClick={() => void state.refetch()}>{lang === 'ru' ? 'Повторить' : 'Reîncearcă'}</Button> : state.data && <p className="my-2 text-sm">{state.data.paused ? (lang === 'ru' ? 'Генерация приостановлена' : 'Generare oprită') : (lang === 'ru' ? 'Генерация активна' : 'Generare activă')}{explanation ? ` · ${explanation}` : ''}</p>}
    {state.data?.paused && <Button disabled={busy} onClick={async () => {
      setBusy(true); setError('');
      try { await resume(); await state.refetch(); } catch (e) { setError(e instanceof Error ? e.message : 'Error'); } finally { setBusy(false); }
    }}>{lang === 'ru' ? 'Возобновить после проверки' : 'Reia după verificare'}</Button>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}