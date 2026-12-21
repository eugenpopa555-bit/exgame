import { type ReactNode, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { adminSetMaintenance } from '@/lib/exg.functions';
import { maintenanceExempt } from '@/lib/maintenance';
import { shortAiPath } from '@/lib/guest-translate';
import { GuestAiShort } from '@/components/exai/GuestAiShort';
import { useI18n } from '@/lib/i18n';
import { Switch } from '@/components/ui/switch';
import robot from '@/assets/ex-robot-maintenance-complete.webp.asset.json';

const key = ['maintenance-status'];
async function readMaintenance() {
  const { data, error } = await supabase.rpc('maintenance_status');
  if (error) throw error;
  return data;
}
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const location = useRouterState({ select: s => s.location });
  const exempt = maintenanceExempt(location.pathname, location.search);
  const status = useQuery({ queryKey: key, queryFn: readMaintenance, staleTime: 0, refetchInterval: 30_000, refetchOnWindowFocus: true });
  const [checked, setChecked] = useState(false);
  if (exempt || status.data === false) return children;
  const screen = <main className="maintenance-screen" aria-label="Revenim în curând">
    <div className="maintenance-panel">
      <img src={robot.url} width={768} height={940} fetchPriority="high" alt="Robot EX. Revenim în curând. Aplicația este momentan indisponibilă. Lucrăm la o nouă actualizare." />
      <button className="maintenance-action" disabled={status.isFetching} onClick={async () => { await status.refetch(); setChecked(true); }}>
        <ArrowRight aria-hidden="true" />{status.isFetching ? 'Se verifică disponibilitatea…' : 'Verifică disponibilitatea'}
      </button>
      <p className="maintenance-note" role="status">{status.isError ? 'Nu putem verifica acum. Verifică conexiunea la internet.' : checked ? 'Lucrăm în continuare la actualizare. Revenim în curând!' : 'Mulțumim pentru răbdare!'}</p>
    </div>
  </main>;
  // exgame.app/AI leads to the account-free EX AI page, which the robot never covers.
  return shortAiPath(location.pathname) ? <GuestAiShort fallback={screen} /> : screen;
}
export function MaintenanceAdmin() {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => lang === 'ru' ? ru : ro;
  const client = useQueryClient();
  const status = useQuery({ queryKey: key, queryFn: readMaintenance });
  const save = useServerFn(adminSetMaintenance);
  const mutation = useMutation({ mutationFn: (enabled: boolean) => save({ data: { enabled } }), onSuccess: async result => {
    client.setQueryData(key, result.maintenance_enabled);
    await client.invalidateQueries({ queryKey: ['settings'] });
    toast.success(L('Ecranul de mentenanță a fost actualizat', 'Экран обслуживания обновлён'));
  }, onError: () => toast.error(L('Setarea nu a fost salvată', 'Настройка не сохранена')) });
  return <section className="glass-card mb-6 space-y-3 p-4">
    <h2 className="text-xl">{L('Revenim în curând · ecran de intrare', 'Скоро вернёмся · экран входа')}</h2>
    <div className="flex items-center justify-between gap-4">
      <label htmlFor="maintenance-enabled">{L('Arată înainte de conectare și intrare', 'Показывать перед входом в приложение')}</label>
      <Switch id="maintenance-enabled" checked={status.data === true} disabled={status.isPending || status.isError || mutation.isPending} onCheckedChange={enabled => mutation.mutate(enabled)} />
    </div>
    <p className="text-sm text-muted-foreground">{L('Pornit: jucătorii văd robotul și nu intră în aplicație. Oprit: conectarea și aplicația revin. Accesul administratorului rămâne disponibil.', 'Включено: игроки видят робота и не входят в приложение. Выключено: вход и приложение снова доступны. Доступ администратора сохраняется.')}</p>
    {status.isError && <p role="alert">{L('Nu putem citi setarea. Reîncarcă pagina.', 'Не удалось прочитать настройку. Обнови страницу.')}</p>}
  </section>;
}
