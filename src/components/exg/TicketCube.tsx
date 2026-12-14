import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useGateReport } from '@/lib/entry-flow';
import { useEntryPass } from '@/lib/entry-gifts';
import { isGamePath } from '@/lib/feedback';
import { useEntryCover, usePreloadImages } from '@/lib/perf-engine';
import { cubeSounds } from '@/lib/menu-sounds';
import { asCubeResult, asCubeStatus, type CubeResult, type CubeStatus } from '@/lib/ticket-cube';
import bgArt from '@/assets/ticket-cube/cube-bg.webp.asset.json';
import cubeArt from '@/assets/ticket-cube/cube.webp.asset.json';
import buttonArt from '@/assets/ticket-cube/cube-button.webp.asset.json';
import ticketArt from '@/assets/ticket-cube/ff-ticket.webp.asset.json';

const HITS = 3, SHATTER_MS = 900, DROP_MS = 330;
const SPARKS = [[6, 18], [88, 10], [94, 62], [10, 78], [50, 0], [72, 92]] as const;

type Chip = { dx: number; dy: number; r: number; s: number };
type Impact = { id: number; x: number; y: number; d: string; chips: Chip[] };
type Shard = { clip: string; origin: string; dx: number; dy: number; r: number; delay: number };

/** One blow: cracks that branch away from the struck point and small chips of ice that fly off it. */
function makeImpact(id: number, x: number, y: number, strength: number): Impact {
  const rays = 6 + strength, parts: string[] = [], Y = y * 1.163;
  for (let k = 0; k < rays; k++) {
    let angle = (k / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.6, px = x, py = Y;
    const steps = 3 + Math.floor(Math.random() * 2), length = (9 + Math.random() * 12) * (0.75 + strength * 0.4);
    let line = `M${px.toFixed(1)} ${py.toFixed(1)}`;
    for (let i = 0; i < steps; i++) {
      angle += (Math.random() - 0.5) * 0.8;
      px += Math.cos(angle) * (length / steps); py += Math.sin(angle) * (length / steps);
      line += `L${px.toFixed(1)} ${py.toFixed(1)}`;
      if (i === 1 && Math.random() < 0.7) {
        const fork = angle + (Math.random() < 0.5 ? 0.9 : -0.9), reach = length * 0.3;
        line += `M${px.toFixed(1)} ${py.toFixed(1)}L${(px + Math.cos(fork) * reach).toFixed(1)} ${(py + Math.sin(fork) * reach).toFixed(1)}M${px.toFixed(1)} ${py.toFixed(1)}`;
      }
    }
    parts.push(line);
  }
  const chips = Array.from({ length: 9 + strength * 3 }, () => {
    const angle = Math.random() * Math.PI * 2, far = 12 + Math.random() * 26;
    return { dx: Math.cos(angle) * far, dy: Math.sin(angle) * far - 6, r: (Math.random() - 0.5) * 540, s: 0.5 + Math.random() };
  });
  return { id, x, y, d: parts.join(''), chips };
}

/** The cube cut once into jagged pieces of ice; each piece flies away from the centre and falls. */
const SHARDS: Shard[] = (() => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cols = 4, rows = 5, points: Array<Array<[number, number]>> = [];
  for (let r = 0; r <= rows; r++) {
    const row: Array<[number, number]> = [];
    for (let c = 0; c <= cols; c++) row.push([
      (c / cols) * 100 + (c > 0 && c < cols ? (rnd() - 0.5) * 15 : 0),
      (r / rows) * 100 + (r > 0 && r < rows ? (rnd() - 0.5) * 12 : 0),
    ]);
    points.push(row);
  }
  const at = (r: number, c: number): [number, number] => points[r]?.[c] ?? [0, 0];
  const out: Shard[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = at(r, c), b = at(r, c + 1), d = at(r + 1, c), e = at(r + 1, c + 1);
    const pieces = rnd() < 0.5 ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
    for (const tri of pieces) {
      const cx = tri.reduce((sum, p) => sum + p[0], 0) / 3, cy = tri.reduce((sum, p) => sum + p[1], 0) / 3;
      out.push({
        clip: `polygon(${tri.map((p) => `${p[0].toFixed(1)}% ${p[1].toFixed(1)}%`).join(',')})`,
        origin: `${cx.toFixed(1)}% ${cy.toFixed(1)}%`,
        dx: (cx - 50) * (1.6 + rnd() * 1.6), dy: (cy - 50) * (1.1 + rnd() * 1.2) - 8,
        r: (rnd() - 0.5) * 520, delay: rnd() * 0.07,
      });
    }
  }
  return out;
})();

export const ticketCubeKey = (userId: string | null | undefined) => ['ticket-cube', userId] as const;
/** The player's own ticket count, exchange rate and whether today's cube is still waiting. */
export async function readTicketCube(): Promise<CubeStatus | null> {
  const { data, error } = await supabase.rpc('ticket_cube_status');
  return error ? null : asCubeStatus(data);
}

function CubeButton({ label, onClick, disabled, small, long }: { label: string; onClick: () => void; disabled?: boolean; small?: boolean; long?: boolean }) {
  return <button type="button" className={`tc-button${small ? ' tc-button-small' : ''}${long ? ' tc-button-long' : ''}`} disabled={disabled} onClick={onClick}>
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
  // The owner asked that administrators never get the entry screens, except one-offs prepared for them.
  const pass = useEntryPass('cube');
  const active = pass.active;
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const status = useQuery({ queryKey: ticketCubeKey(userId), enabled: active, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: true, queryFn: readTicketCube });
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'shatter' | 'tickets'>('idle');
  const [result, setResult] = useState<CubeResult | null>(null);
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [busy, setBusy] = useState(false);
  const hits = useRef(0);
  const cubeRef = useRef<HTMLDivElement>(null);
  const failures = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); }, []);
  const reset = () => { setPhase('idle'); setResult(null); setImpacts([]); hits.current = 0; };
  useEffect(() => { setOpen(false); reset(); failures.current = 0; }, [userId]);

  const waiting = active && !!status.data?.enabled && !status.data.done;
  useGateReport('cube', !userId ? 'idle' : pass.loading || (active && status.isPending) ? 'loading' : open || (waiting && !inGame) ? 'open' : 'idle');
  // An opening in progress is never interrupted by a refreshed status; a new one starts only outside a running game.
  useEffect(() => { if (!open && waiting && !inGame) { setOpen(true); reset(); } }, [open, waiting, inGame]);

  usePreloadImages(active, [bgArt.url, cubeArt.url, buttonArt.url, ticketArt.url]);
  useEntryCover(!!userId && open);
  const later = (ms: number, work: () => void) => { timers.current.push(window.setTimeout(work, ms)); };
  const patch = (next: Partial<CubeStatus>) => client.setQueryData<CubeStatus | null>(ticketCubeKey(userId), (now) => (now ? { ...now, ...next } : now));
  const close = () => { setOpen(false); reset(); };

  /** The cube never moves on its own: each blow shakes it, cracks the ice where it landed and throws chips. */
  const strike = (x: number, y: number) => {
    hits.current += 1;
    const n = hits.current;
    setImpacts((list) => [...list, makeImpact(n, x, y, n)]);
    cubeSounds.hit(n);
    try { navigator.vibrate?.(n >= HITS ? [30, 40, 90] : 35); } catch { /* no vibration on this phone */ }
    const push = 0.7 + n * 0.5, side = x < 50 ? 1 : -1;
    cubeRef.current?.animate([
      { transform: 'none' },
      { transform: `translate(${side * push}%, ${push * 0.6}%) rotate(${side * push * 0.5}deg) scale(0.985)`, offset: 0.12 },
      { transform: `translate(${-side * push * 0.7}%, ${-push * 0.3}%) rotate(${-side * push * 0.35}deg)`, offset: 0.34 },
      { transform: `translate(${side * push * 0.35}%, 0) rotate(${side * push * 0.15}deg)`, offset: 0.58 },
      { transform: `translate(${-side * push * 0.15}%, 0)`, offset: 0.8 },
      { transform: 'none' },
    ], { duration: 360, easing: 'ease-out' });
  };
  const shatter = (won: CubeResult) => {
    setPhase('shatter');
    cubeSounds.shatter();
    later(SHATTER_MS, () => {
      setPhase('tickets');
      for (let i = 0; i < won.won; i++) later(i * DROP_MS + 300, () => cubeSounds.ticket(i));
      if (won.won > 1) later(won.won * DROP_MS + 380, () => cubeSounds.win(won.won));
    });
  };
  const hit = async (x = 42 + Math.random() * 16, y = 38 + Math.random() * 18) => {
    if (busy || phase !== 'idle') return;
    const px = Math.min(74, Math.max(26, x)), py = Math.min(76, Math.max(24, y));
    if (result) { strike(px, py); if (hits.current >= HITS) shatter(result); return; }
    // The first blow lands at once; the database decides the tickets before the ice can break.
    setBusy(true);
    strike(px, py);
    try {
      const { data, error } = await supabase.rpc('ticket_cube_take');
      const won = error ? null : asCubeResult(data);
      if (!won) {
        failures.current += 1;
        setImpacts([]); hits.current = 0;
        const message = error?.message ?? '';
        if (/Already opened|Cube closed/.test(message)) { patch({ done: true }); close(); void status.refetch(); return; }
        toast.error(L('Cubul nu s-a putut deschide. Încearcă din nou.', 'Не удалось открыть куб. Попробуй ещё раз.'));
        // A broken connection must not keep the player out of the app.
        if (failures.current >= 2) { patch({ done: true }); close(); }
        return;
      }
      setResult(won);
      pass.used();
      patch({ done: won.done, tickets: won.tickets });
    } finally { setBusy(false); }
  };
  const next = () => {
    cubeSounds.tap();
    const now = client.getQueryData<CubeStatus | null>(ticketCubeKey(userId));
    if (active && now && now.enabled && !now.done) reset(); else close();
  };

  if (!userId || !open || typeof document === 'undefined') return null;
  const n = result?.won ?? 1;
  const got = lang === 'ru'
    ? `Тебе выпал${n === 1 ? '' : 'о'} ${n} ${n === 1 ? 'билет' : n < 5 ? 'билета' : 'билетов'}`
    : `Ai primit ${n === 1 ? 'un cartonaș' : `${n} cartonașe`}`;
  return createPortal(<div className="tc-gate" role="dialog" aria-modal="true" aria-label={L('Cubul zilnic', 'Ежедневный куб')} style={{ backgroundImage: `url(${bgArt.url})` }}>
    <div className="tc-stage" data-phase={phase}>
      {phase !== 'tickets' && <div className="tc-open">
        <div ref={cubeRef} className="tc-cube" data-phase={phase} data-hits={impacts.length} onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          void hit(((event.clientX - box.left) / box.width) * 100, ((event.clientY - box.top) / box.height) * 100);
        }}>
          <span className="tc-cube-flash" aria-hidden="true" />
          <img src={cubeArt.url} alt="" width={711} height={827} draggable={false} fetchPriority="high" />
          <span className="tc-cube-shine" style={{ '--cube': `url(${cubeArt.url})` } as CSSProperties} aria-hidden="true" />
          <span className="tc-cracks" style={{ '--cube': `url(${cubeArt.url})` } as CSSProperties} aria-hidden="true">
            <svg viewBox="0 0 100 116.3" preserveAspectRatio="none">
              {impacts.map((impact) => <g key={impact.id}>
                <path className="tc-crack-glow" d={impact.d} pathLength={1} />
                <path className="tc-crack" d={impact.d} pathLength={1} />
                <circle className="tc-crack-core" cx={impact.x} cy={impact.y * 1.163} r={2.2} />
              </g>)}
            </svg>
          </span>
          {impacts.map((impact) => <span key={impact.id} className="tc-impact" style={{ left: `${impact.x}%`, top: `${impact.y}%` }} aria-hidden="true">
            <i className="tc-puff" />
            {impact.chips.map((chip, i) => <i key={i} className="tc-chip" style={{ '--dx': `${chip.dx}cqw`, '--dy': `${chip.dy}cqw`, '--r': `${chip.r}deg`, '--s': chip.s } as CSSProperties} />)}
          </span>)}
          {phase === 'shatter' && SHARDS.map((shard, i) => <i key={i} className="tc-shard" aria-hidden="true" style={{ backgroundImage: `url(${cubeArt.url})`, clipPath: shard.clip, transformOrigin: shard.origin, animationDelay: `${shard.delay}s`, '--dx': `${shard.dx}%`, '--dy': `${shard.dy}%`, '--r': `${shard.r}deg` } as CSSProperties} />)}
        </div>
        <CubeButton long label={L('SPARGE GHEAȚA', 'РАЗБЕЙ ЛЁД')} disabled={busy || phase !== 'idle'} onClick={() => void hit()} />
      </div>}

      {phase === 'tickets' && result && <div className="tc-prize">
        <div className="tc-fan" style={{ '--n': n } as CSSProperties}>
          <span className="tc-rays" aria-hidden="true" />
          {Array.from({ length: n }, (_, i) => <span key={i} className="tc-slot" style={{ '--i': i, '--o': i - (n - 1) / 2 } as CSSProperties}><CrystalTicket className="tc-drop" /></span>)}
          {SPARKS.map(([left, top], i) => <i key={i} className="tc-spark" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
        </div>
        <h2 className="tc-count" style={{ '--n': n } as CSSProperties}>X{n}</h2>
        <p className="tc-got">{got}</p>
        <CubeButton small label={L('CONTINUĂ', 'ДАЛЕЕ')} onClick={next} />
      </div>}
    </div>
  </div>, document.body);
}
