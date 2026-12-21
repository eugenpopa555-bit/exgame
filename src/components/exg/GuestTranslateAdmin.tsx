import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { adminGuestTranslateGet, adminGuestTranslateSave } from '@/lib/guest-translate.functions';
import { GUEST_DAILY_MAX, guestDailyLimit, guestLinkPath } from '@/lib/guest-translate';
import { useI18n } from '@/lib/i18n';
import { Switch } from '@/components/ui/switch';

const queryKey = ['admin-guest-translate'];
const SITE = 'https://exgame.app';

/** The owner switches the account-free translator link, copies it, replaces it and sets how often it may start per day. */
export function GuestTranslateAdmin() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const read = useServerFn(adminGuestTranslateGet);
  const save = useServerFn(adminGuestTranslateSave);
  const status = useQuery({ queryKey, queryFn: () => read() });
  const [limit, setLimit] = useState('');
  useEffect(() => { if (status.data) setLimit(String(status.data.dailyLimit)); }, [status.data]);
  const mutation = useMutation({
    mutationFn: (input: { enabled?: boolean; dailyLimit?: number; renew?: boolean }) => save({ data: input }),
    onSuccess: (result) => { client.setQueryData(queryKey, result); toast.success(L('Linkul traducătorului a fost actualizat', 'Ссылка переводчика обновлена')); },
    onError: () => toast.error(L('Setarea nu a fost salvată', 'Настройка не сохранена')),
  });
  const url = status.data?.key ? `${SITE}${guestLinkPath(status.data.key)}` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast.success(L('Link copiat', 'Ссылка скопирована')); }
    catch { toast.error(L('Nu am putut copia. Ține apăsat pe link.', 'Не удалось скопировать. Зажми ссылку.')); }
  };
  const busy = status.isPending || status.isError || mutation.isPending;
  return <section className="glass-card mb-6 space-y-3 p-4">
    <h2 className="text-xl">{L('Traducător · link fără cont', 'Переводчик · ссылка без аккаунта')}</h2>
    <div className="flex items-center justify-between gap-4">
      <label htmlFor="guest-translate-enabled">{L('Linkul este pornit', 'Ссылка включена')}</label>
      <Switch id="guest-translate-enabled" checked={status.data?.enabled === true} disabled={busy} onCheckedChange={(enabled) => mutation.mutate({ enabled })} />
    </div>
    {url && <>
      <p className="break-all rounded-2xl bg-secondary p-3 text-sm select-all">{url}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-neon inline-flex items-center justify-center gap-2" disabled={busy} onClick={() => void copy()}><Copy className="size-4" />{L('Copiază linkul', 'Скопировать')}</button>
        <button type="button" className="inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-4 py-2" disabled={busy} onClick={() => { if (window.confirm(L('Linkul vechi nu va mai merge. Faci unul nou?', 'Старая ссылка перестанет работать. Создать новую?'))) mutation.mutate({ renew: true }); }}><RefreshCw className="size-4" />{L('Link nou', 'Новая ссылка')}</button>
      </div>
    </>}
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <label htmlFor="guest-translate-limit">{L('Porniri pe zi prin link', 'Запусков в день по ссылке')}</label>
      <input id="guest-translate-limit" inputMode="numeric" className="w-20 rounded-full bg-secondary px-3 py-2 text-center" value={limit} disabled={busy}
        onChange={(event) => setLimit(event.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={() => { const next = guestDailyLimit(limit); setLimit(String(next)); if (status.data && next !== status.data.dailyLimit) mutation.mutate({ dailyLimit: next }); }} />
    </div>
    <p className="text-sm text-muted-foreground">{L(`Oricine are linkul pornește traducătorul fără cont și folosește creditele tale AI, cel mult de atâtea ori pe zi (maximum ${GUEST_DAILY_MAX}). Trimite-l doar oamenilor cu care vorbești. „Link nou” îl oprește pe cel vechi.`, `Любой, у кого есть ссылка, запускает переводчик без аккаунта и тратит твои AI-кредиты, не чаще указанного числа раз в день (максимум ${GUEST_DAILY_MAX}). Отправляй её только тем, с кем говоришь. «Новая ссылка» отключает старую.`)}</p>
    {status.isError && <p role="alert">{L('Nu putem citi setarea. Reîncarcă pagina.', 'Не удалось прочитать настройку. Обнови страницу.')}</p>}
  </section>;
}
