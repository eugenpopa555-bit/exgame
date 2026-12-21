import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { adminGuestTranslateGet, adminGuestTranslateSave } from '@/lib/guest-translate.functions';
import { GUEST_DAILY_MAX, GUEST_MSG_DAILY, GUEST_MSG_PER_VISITOR, guestAiPath, guestDailyLimit, guestLinkPath } from '@/lib/guest-translate';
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
    onSuccess: (result) => { client.setQueryData(queryKey, result); toast.success(L('Linkul a fost actualizat', 'Ссылка обновлена')); },
    onError: () => toast.error(L('Setarea nu a fost salvată', 'Настройка не сохранена')),
  });
  const url = status.data?.key ? `${SITE}${guestLinkPath(status.data.key)}` : '';
  const aiUrl = status.data?.key ? `${SITE}${guestAiPath(status.data.key)}` : '';
  const copy = async (address: string) => {
    try { await navigator.clipboard.writeText(address); toast.success(L('Link copiat', 'Ссылка скопирована')); }
    catch { toast.error(L('Nu am putut copia. Ține apăsat pe link.', 'Не удалось скопировать. Зажми ссылку.')); }
  };
  const busy = status.isPending || status.isError || mutation.isPending;
  return <section className="glass-card mb-6 space-y-3 p-4">
    <h2 className="text-xl">{L('EX AI și traducător · link fără cont', 'EX AI и переводчик · ссылка без аккаунта')}</h2>
    <div className="flex items-center justify-between gap-4">
      <label htmlFor="guest-translate-enabled">{L('Linkul este pornit', 'Ссылка включена')}</label>
      <Switch id="guest-translate-enabled" checked={status.data?.enabled === true} disabled={busy} onCheckedChange={(enabled) => mutation.mutate({ enabled })} />
    </div>
    {url && <>
      <h3 className="text-sm font-semibold">{L('Toată pagina EX AI (chat, voce, traducător)', 'Вся страница EX AI (чат, голос, переводчик)')}</h3>
      <p className="break-all rounded-2xl bg-secondary p-3 text-sm select-all">{aiUrl}</p>
      <button type="button" className="btn-neon inline-flex w-full items-center justify-center gap-2" disabled={busy} onClick={() => void copy(aiUrl)}><Copy className="size-4" />{L('Copiază linkul EX AI', 'Скопировать ссылку EX AI')}</button>
      <h3 className="text-sm font-semibold">{L('Doar traducătorul', 'Только переводчик')}</h3>
      <p className="break-all rounded-2xl bg-secondary p-3 text-sm select-all">{url}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-neon inline-flex items-center justify-center gap-2" disabled={busy} onClick={() => void copy(url)}><Copy className="size-4" />{L('Copiază linkul', 'Скопировать')}</button>
        <button type="button" className="inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-4 py-2" disabled={busy} onClick={() => { if (window.confirm(L('Linkurile vechi nu vor mai merge. Faci unele noi?', 'Старые ссылки перестанут работать. Создать новые?'))) mutation.mutate({ renew: true }); }}><RefreshCw className="size-4" />{L('Link nou', 'Новая ссылка')}</button>
      </div>
    </>}
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <label htmlFor="guest-translate-limit">{L('Porniri de voce sau traducător pe zi', 'Запусков голоса или переводчика в день')}</label>
      <input id="guest-translate-limit" inputMode="numeric" className="w-20 rounded-full bg-secondary px-3 py-2 text-center" value={limit} disabled={busy}
        onChange={(event) => setLimit(event.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={() => { const next = guestDailyLimit(limit); setLimit(String(next)); if (status.data && next !== status.data.dailyLimit) mutation.mutate({ dailyLimit: next }); }} />
    </div>
    <p className="text-sm text-muted-foreground">{L(`Oricine are linkul folosește EX AI fără cont, pe creditele tale AI: vocea și traducătorul pornesc cel mult de atâtea ori pe zi (maximum ${GUEST_DAILY_MAX}), iar chatul scris primește cel mult ${GUEST_MSG_DAILY} de mesaje pe zi în total și ${GUEST_MSG_PER_VISITOR} de la un vizitator. Trimite-l doar oamenilor cu care vorbești. „Link nou” le oprește pe cele vechi.`, `Любой, у кого есть ссылка, пользуется EX AI без аккаунта за твои AI-кредиты: голос и переводчик запускаются не чаще указанного числа раз в день (максимум ${GUEST_DAILY_MAX}), а письменный чат принимает не больше ${GUEST_MSG_DAILY} сообщений в день всего и ${GUEST_MSG_PER_VISITOR} от одного посетителя. Отправляй её только тем, с кем говоришь. «Новая ссылка» отключает старые.`)}</p>
    {status.isError && <p role="alert">{L('Nu putem citi setarea. Reîncarcă pagina.', 'Не удалось прочитать настройку. Обнови страницу.')}</p>}
  </section>;
}
