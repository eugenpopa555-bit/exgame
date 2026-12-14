import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gem, Minus, Plus, ArrowRight, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useI18n } from '@/lib/i18n';
import { cubeSounds } from '@/lib/menu-sounds';
import { asExchangeResult, exchangeLots, ticketsToNextLot, type CubeStatus, type ExchangeResult } from '@/lib/ticket-cube';
import { BackButton } from './BackButton';
import { CrystalTicket, readTicketCube, ticketCubeKey } from './TicketCube';

/** The player's tickets and their exchange into wallet diamonds; the database checks the count and the rate. */
export function TicketExchange({ userId }: { userId: string }) {
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const status = useQuery({ queryKey: ticketCubeKey(userId), queryFn: readTicketCube, staleTime: 0 });
  const [lots, setLots] = useState(1);
  const [done, setDone] = useState<ExchangeResult | null>(null);
  const hide = useRef<number | null>(null);
  useEffect(() => () => { if (hide.current !== null) window.clearTimeout(hide.current); }, []);

  const s = status.data;
  const tickets = s?.tickets ?? 0, rateTickets = s?.rateTickets ?? 10, rateDiamonds = s?.rateDiamonds ?? 5;
  const max = exchangeLots(tickets, rateTickets);
  const chosen = Math.min(Math.max(1, lots), Math.max(1, max));
  const missing = ticketsToNextLot(tickets, rateTickets);
  const progress = max > 0 ? 100 : Math.round((tickets / rateTickets) * 100);

  const exchange = useMutation({
    mutationFn: async (count: number): Promise<ExchangeResult> => {
      const { data, error } = await supabase.rpc('ticket_exchange', { _lots: count });
      const result = error ? null : asExchangeResult(data);
      if (!result) throw new Error(error?.message ?? 'failed');
      return result;
    },
    onSuccess: (result) => {
      cubeSounds.exchange();
      client.setQueryData<CubeStatus | null>(ticketCubeKey(userId), (now) => (now ? { ...now, tickets: result.tickets, wallet: result.wallet } : now));
      void client.invalidateQueries({ queryKey: ['prize-wallet', userId] });
      setLots(1); setDone(result);
      if (hide.current !== null) window.clearTimeout(hide.current);
      hide.current = window.setTimeout(() => setDone(null), 3200);
    },
    onError: (error) => {
      toast.error(/Not enough/.test(error.message) ? L('Nu ai destule cartonașe.', 'Недостаточно билетов.') : L('Schimbul nu a reușit. Încearcă din nou.', 'Обмен не удался. Попробуй ещё раз.'));
      void status.refetch();
    },
  });
  const step = (by: number) => { cubeSounds.tap(); setLots(Math.min(Math.max(1, chosen + by), Math.max(1, max))); };

  return <>
    <div className="tx-bg" aria-hidden="true" />
    <div className="tx-page">
      <header className="tx-head">
        <BackButton />
        <h1>{L('Cartonașe', 'Билеты')}</h1>
        <span className="tx-wallet" title={L('Portofelul meu', 'Мой кошелёк')}><Wallet aria-hidden="true" /><b>{s?.wallet ?? 0}</b> 💎</span>
      </header>

      <section className="tx-glass tx-hero" aria-live="polite">
        <CrystalTicket className="tx-hero-ticket" />
        <p className="tx-label">{L('Cartonașele mele', 'Мои билеты')}</p>
        <p className="tx-balance" data-testid="ticket-balance">{status.isPending ? '…' : tickets}</p>
        {done && <p className="tx-done" role="status">+{done.diamonds} 💎 {L('în portofel', 'в кошельке')}</p>}
      </section>

      <section className="tx-glass tx-rate">
        <div className="tx-side"><CrystalTicket className="tx-mini" /><b>{rateTickets}</b><span>{L('cartonașe', 'билетов')}</span></div>
        <ArrowRight className="tx-arrow" aria-hidden="true" />
        <div className="tx-side"><span className="tx-gem"><Gem aria-hidden="true" /></span><b>{rateDiamonds}</b><span>{L('diamante', 'алмазов')}</span></div>
      </section>

      {status.isError || (status.isSuccess && !s) ? <p role="alert" className="tx-glass tx-note">{L('Cartonașele nu au putut fi citite. Încearcă din nou.', 'Не удалось прочитать билеты. Попробуй ещё раз.')}</p>
        : max > 0 ? <section className="tx-glass tx-form">
          <p className="tx-label">{L('Cât schimbi', 'Сколько меняешь')}</p>
          <div className="tx-stepper">
            <button type="button" aria-label={L('Mai puțin', 'Меньше')} disabled={chosen <= 1 || exchange.isPending} onClick={() => step(-1)}><Minus /></button>
            <p><b>{chosen * rateTickets}</b> <span>{L('cartonașe', 'билетов')}</span><ArrowRight aria-hidden="true" /><b>{chosen * rateDiamonds}</b> 💎</p>
            <button type="button" aria-label={L('Mai mult', 'Больше')} disabled={chosen >= max || exchange.isPending} onClick={() => step(1)}><Plus /></button>
          </div>
          {max > 1 && <button type="button" className="tx-max" disabled={chosen >= max || exchange.isPending} onClick={() => { cubeSounds.tap(); setLots(max); }}>{L('Toate', 'Все')} · {max * rateTickets}</button>}
          <button type="button" className="tx-go" disabled={exchange.isPending} onClick={() => exchange.mutate(chosen)}>
            {exchange.isPending ? L('Se schimbă…', 'Обмен…') : `${L('SCHIMBĂ ÎN', 'ОБМЕНЯТЬ НА')} ${chosen * rateDiamonds} 💎`}
          </button>
        </section>
        : <section className="tx-glass tx-form">
          <p className="tx-label">{L(`Îți mai trebuie ${missing} ${missing === 1 ? 'cartonaș' : 'cartonașe'}`, `Нужно ещё билетов: ${missing}`)}</p>
          <div className="tx-bar" role="progressbar" aria-valuemin={0} aria-valuemax={rateTickets} aria-valuenow={Math.min(tickets, rateTickets)}><i style={{ '--p': `${progress}%` } as CSSProperties} /></div>
          <p className="tx-small">{tickets} / {rateTickets}</p>
          <button type="button" className="tx-go" disabled>{L('SCHIMBĂ ÎN', 'ОБМЕНЯТЬ НА')} {rateDiamonds} 💎</button>
        </section>}

      <p className="tx-note tx-glass">{L('În fiecare zi, la intrarea în aplicație, cubul îți dă sigur 1 cartonaș — cu noroc până la X5. Diamantele din schimb intră imediat în portofel.', 'Каждый день при входе в приложение куб точно даёт 1 билет — если повезёт, до X5. Алмазы после обмена сразу попадают в кошелёк.')}</p>
    </div>
  </>;
}
