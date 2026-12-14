import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isGamePath } from '@/lib/feedback';
import { cubeSounds } from '@/lib/menu-sounds';
import { asCubeResult, asCubeStatus, type CubeResult, type CubeStatus } from '@/lib/ticket-cube';
import bgArt from '@/assets/ticket-cube/cube-bg.webp.asset.json';
import cubeArt from '@/assets/ticket-cube/cube.webp.asset.json';
import buttonArt from '@/assets/ticket-cube/cube-button.webp.asset.json';
import ticketArt from '@/assets/ticket-cube/ff-ticket.webp.asset.json';

const SPIN_MS = 2600, BURST_MS = 620, DROP_MS = 330;
const SPARKS = [[6, 18], [88, 10], [94, 62], [10, 78], [50, 0], [72, 92]] as const;

export const ticketCubeKey = (userId: string | null | undefined) => ['ticket-cube', userId] as const;
/** The player's own ticket count, exchange rate and whether today's cube is still waiting. */
export async function readTicketCube(): Promise<CubeStatus | null> {
  const { data, error } = await supabase.rpc('ticket_cube_status');
  return error ? null : asCubeStatus(data);
}

function CubeButton({ label, onClick, disabled, small }: { label: string; onClick: () => void; disabled?: boolean; small?: boolean }) {
  return <button type="button" className={`tc-button${small ? ' tc-button-small' : ''}`} disabled={disabled} onClick={onClick}>
    <img src={buttonArt.url} alt="" width={611} height={210} draggable={false} /><span>{label}</span>
  </button>;
}

/** Crystal tickets with a moving glass glint that follows the ticket's own outline. */
export function CrystalTicket({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span className={`tc-ticket ${className}`} style={{ '--ticket': `url(${ticketArt.url})`, ...style } as CSSProperties}>
    <img src={ticketArt.url} alt="" width={784} height={502} draggable={false} />
    <i className="tc-ticket-shine" aria-hidden="true" />
  </span>;
}

/** Once per day, after the entry reel, a signed-in player opens the cube: the database gives 1 to 5 tickets. */
export function TicketCubeGate() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const status = useQuery({ queryKey: ticketCubeKey(userId), enabled: !!userId, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: true, queryFn: readTicketCube });
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'burst' | 'tickets'>('idle');
  const [result, setResult] = useState<CubeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const failures = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); }, []);
  useEffect(() => { setOpen(false); setPhase('idle'); setResult(null); failures.current = 0; }, [userId]);

  const waiting = !!status.data?.enabled && !status.data.done;
  // An opening in progress is never interrupted by a refreshed status; a new one starts only outside a running game.
  useEffect(() => { if (!open && waiting && !inGame) { setOpen(true); setPhase('idle'); setResult(null); } }, [open, waiting, inGame]);

  const later = (ms: number, work: () => void) => { timers.current.push(window.setTimeout(work, ms)); };
  const patch = (next: Partial<CubeStatus>) => client.setQueryData<CubeStatus | null>(ticketCubeKey(userId), (now) => (now ? { ...now, ...next } : now));
  const close = () => { setOpen(false); setPhase('idle'); setResult(null); };

  const spin = async () => {
    if (busy || phase !== 'idle') return;
    setBusy(true);
    cubeSounds.tap();
    try {
      const { data, error } = await supabase.rpc('ticket_cube_take');
      const won = error ? null : asCubeResult(data);
      if (!won) {
        failures.current += 1;
        const message = error?.message ?? '';
        if (/Already opened|Cube closed/.test(message)) { patch({ done: true }); close(); void status.refetch(); return; }
        toast.error(L('Cubul nu s-a putut deschide. Încearcă din nou.', 'Не удалось открыть куб. Попробуй ещё раз.'));
        // A broken connection must not keep the player out of the app.
        if (failures.current >= 2) { patch({ done: true }); close(); }
        return;
      }
      setResult(won);
      patch({ done: won.done, tickets: won.tickets });
      setPhase('spinning');
      cubeSounds.spin(SPIN_MS / 1000);
      later(SPIN_MS, () => { setPhase('burst'); cubeSounds.burst(); });
      later(SPIN_MS + BURST_MS, () => {
        setPhase('tickets');
        for (let i = 0; i < won.won; i++) later(i * DROP_MS + 300, () => cubeSounds.ticket(i));
        if (won.won > 1) later(won.won * DROP_MS + 380, () => cubeSounds.win(won.won));
      });
    } finally { setBusy(false); }
  };
  const next = () => {
    cubeSounds.tap();
    const now = client.getQueryData<CubeStatus | null>(ticketCubeKey(userId));
    if (now && now.enabled && !now.done) { setPhase('idle'); setResult(null); } else close();
  };

  if (!userId || !open || typeof document === 'undefined') return null;
  const n = result?.won ?? 1;
  const got = lang === 'ru'
    ? `Тебе выпал${n === 1 ? '' : 'о'} ${n} ${n === 1 ? 'билет' : n < 5 ? 'билета' : 'билетов'}`
    : `Ai primit ${n === 1 ? 'un cartonaș' : `${n} cartonașe`}`;
  return createPortal(<div className="tc-gate" role="dialog" aria-modal="true" aria-label={L('Cubul zilnic', 'Ежедневный куб')} style={{ backgroundImage: `url(${bgArt.url})` }}>
    <div className="tc-stage" data-phase={phase}>
      {phase !== 'tickets' && <div className="tc-open">
        <div className="tc-cube" data-phase={phase}>
          <span className="tc-cube-flash" aria-hidden="true" />
          <img src={cubeArt.url} alt="" width={711} height={827} draggable={false} fetchPriority="high" />
          <span className="tc-cube-shine" style={{ '--cube': `url(${cubeArt.url})` } as CSSProperties} aria-hidden="true" />
        </div>
        <CubeButton label={L('ÎNVÂRTE', 'КРУТИТЬ')} disabled={busy || phase !== 'idle'} onClick={() => void spin()} />
      </div>}

      {phase === 'tickets' && result && <div className="tc-prize">
        <div className="tc-fan" style={{ '--n': n } as CSSProperties}>
          <span className="tc-rays" aria-hidden="true" />
          {Array.from({ length: n }, (_, i) => <span key={i} className="tc-slot" style={{ '--i': i, '--o': i - (n - 1) / 2 } as CSSProperties}><CrystalTicket className="tc-drop" /></span>)}
          {SPARKS.map(([left, top], i) => <i key={i} className="tc-spark" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
        </div>
        <h2 className="tc-count" style={{ '--n': n } as CSSProperties}>X{n}</h2>
        <p className="tc-got">{got}</p>
        <p className="tc-total">{L('Total cartonașe', 'Всего билетов')}: <b>{result.tickets}</b> · {status.data?.rateTickets ?? 10} = {status.data?.rateDiamonds ?? 5} 💎</p>
        <CubeButton small label={L('CONTINUĂ', 'ДАЛЕЕ')} onClick={next} />
      </div>}
    </div>
  </div>, document.body);
}
