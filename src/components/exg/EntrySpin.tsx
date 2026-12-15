import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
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
import { equipAvatar } from '@/lib/avatar-selection';
import { entryStage, reelStrip, placeReelOutcome, reelTickTimes, type EntryOutcome, type EntryResult, type EntryStatus } from '@/lib/entry-spin';
import { useEntryCover, usePreloadImages } from '@/lib/perf-engine';
import { spinSounds } from '@/lib/menu-sounds';
import { footballCard, footballCardPath } from '@/lib/football-cards';
import { VerifiedSeal, VipSeal } from './PlayerBadges';
import bgArt from '@/assets/entry-spin/spin-bg.webp.asset.json';
import frameArt from '@/assets/entry-spin/spin-frame.webp.asset.json';
import buttonArt from '@/assets/entry-spin/spin-button.webp.asset.json';
import diamondArt from '@/assets/entry-spin/spin-diamond.webp.asset.json';
import pileArt from '@/assets/entry-spin/spin-pile.webp.asset.json';
import boxArt from '@/assets/entry-spin/spin-box.webp.asset.json';
import noneArt from '@/assets/entry-spin/spin-none.png.asset.json';

const STRIP = 32, START = 2, STOP = 27, SPIN_MS = 4600;
const OUTCOMES: EntryOutcome[] = ['none', 'd1', 'd5', 'd10', 'box'];

function asStatus(value: unknown): EntryStatus | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (typeof v['enabled'] !== 'boolean' || typeof v['cost'] !== 'number' || typeof v['balance'] !== 'number') return null;
  return { enabled: v['enabled'], cost: v['cost'], balance: v['balance'], freeDone: v['freeDone'] === true, paidDone: v['paidDone'] === true };
}
function asResult(value: unknown): EntryResult | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const outcome = OUTCOMES.find((name) => name === v['outcome']);
  if (!outcome || typeof v['diamonds'] !== 'number' || typeof v['balance'] !== 'number') return null;
  return { outcome, diamonds: v['diamonds'], balance: v['balance'], cost: typeof v['cost'] === 'number' ? v['cost'] : 0, card: typeof v['card'] === 'string' ? v['card'] : null,
    badge: v['badge'] === 'verified' || v['badge'] === 'vip' ? v['badge'] : null, days: typeof v['days'] === 'number' ? v['days'] : 0,
    // The database says when another gift spin is still waiting; older answers always close the free round.
    freeDone: v['freeDone'] !== false };
}

function Symbol({ kind }: { kind: EntryOutcome }) {
  if (kind === 'none') return <span className="es-sym es-sym-none es-none-glass"><img src={noneArt.url} alt="" width={840} height={752} draggable={false} /></span>;
  if (kind === 'box') return <img className="es-sym es-sym-box" src={boxArt.url} alt="" draggable={false} />;
  if (kind === 'd10') return <img className="es-sym es-sym-pile" src={pileArt.url} alt="" draggable={false} />;
  return <img className={`es-sym ${kind === 'd5' ? 'es-sym-big' : 'es-sym-small'}`} src={diamondArt.url} alt="" draggable={false} />;
}

function ArtButton({ label, onClick, disabled, small, long }: { label: string; onClick: () => void; disabled?: boolean; small?: boolean; long?: boolean }) {
  return <button type="button" className={`es-button${small ? ' es-button-small' : ''}${long ? ' es-button-long' : ''}`} disabled={disabled} onClick={onClick}>
    <img src={buttonArt.url} alt="" draggable={false} /><span>{label}</span>
  </button>;
}

const SPARKS = [[8, 20], [84, 12], [92, 58], [14, 74], [48, 2], [70, 86]] as const;
const SHARDS = Array.from({ length: 12 }, (_, i) => {
  const col = i % 4, row = Math.floor(i / 4);
  return { col, row, dx: (col - 1.5) * 26 + (i % 3 - 1) * 6, dy: (row - 1.4) * 30 - 8, rot: (col - 1.5) * 70 + (row - 1) * 40 };
});

/** Once per day a signed-in player spins the entry reel before using the app; the database decides and pays every outcome. */
export function EntrySpinGate() {
  const { userId, refresh } = useAuth();
  // The owner asked that administrators never get the entry screens, except one-offs prepared for them.
  const pass = useEntryPass('spin');
  const active = pass.active;
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const status = useQuery({
    queryKey: ['entry-spin', userId], enabled: active, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: true,
    queryFn: async (): Promise<EntryStatus | null> => { const { data, error } = await supabase.rpc('entry_spin_status'); return error ? null : asStatus(data); },
  });
  const [round, setRound] = useState<'free' | 'paid' | null>(null);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'prize' | 'box' | 'opening' | 'card'>('idle');
  const [strip, setStrip] = useState<EntryOutcome[]>(() => reelStrip('d5', STRIP, START, () => 0.3));
  const [at, setAt] = useState(START);
  const [result, setResult] = useState<EntryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [equipped, setEquipped] = useState(false);
  const failures = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); }, []);
  useEffect(() => { setRound(null); setPhase('idle'); setResult(null); failures.current = 0; }, [userId]);

  const stage = active ? entryStage(status.data) : null;
  useGateReport('spin', !userId ? 'idle' : pass.loading || (active && status.isPending) ? 'loading' : round || (stage && !inGame) ? 'open' : 'idle');
  // A round in progress is never interrupted by a refreshed status; a new one opens only outside a running game.
  useEffect(() => {
    if (round || !stage || inGame) return;
    setRound(stage === 'free' ? 'free' : 'paid');
    setStrip(reelStrip('d5', STRIP, START)); setAt(START); setPhase('idle'); setResult(null); setEquipped(false);
  }, [stage, round, inGame]);

  usePreloadImages(active, [bgArt.url, frameArt.url, buttonArt.url, diamondArt.url, pileArt.url, boxArt.url, noneArt.url]);
  useEntryCover(!!userId && !!round);
  const cost = status.data?.cost ?? 100;
  const card = useMemo(() => footballCard(result?.card), [result]);
  const later = (ms: number, work: () => void) => { timers.current.push(window.setTimeout(work, ms)); };
  const setStatus = (patch: Partial<EntryStatus>) => client.setQueryData<EntryStatus | null>(['entry-spin', userId], (now) => (now ? { ...now, ...patch } : now));
  const close = () => { setRound(null); setPhase('idle'); setResult(null); };

  const spin = async () => {
    if (busy || phase !== 'idle' || !round) return;
    setBusy(true);
    spinSounds.press();
    try {
      const { data, error } = await supabase.rpc('entry_spin_take', { _paid: round === 'paid' });
      const won = error ? null : asResult(data);
      if (!won) {
        failures.current += 1;
        const message = error?.message ?? '';
        if (/Already spun|Spin closed|Free spin first/.test(message)) { setStatus(round === 'paid' ? { paidDone: true } : { freeDone: true }); close(); void status.refetch(); return; }
        toast.error(/Insufficient/.test(message) ? L('Nu ai destule diamante în portofel.', 'В кошельке недостаточно алмазов.') : L('Nu s-a putut învârti. Încearcă din nou.', 'Не удалось прокрутить. Попробуй ещё раз.'));
        // A broken connection must not keep the player out of the app.
        if (failures.current >= 2 || /Insufficient/.test(message)) { setStatus(round === 'paid' ? { paidDone: true } : { freeDone: true, paidDone: true }); close(); }
        return;
      }
      setResult(won);
      pass.used();
      setStatus(round === 'paid' ? { paidDone: true, balance: won.balance } : { freeDone: won.freeDone, balance: won.balance });
      void client.invalidateQueries({ queryKey: ['prize-wallet', userId] });
      if (won.badge) void client.invalidateQueries({ queryKey: ['own-ff-profile', userId] });
      setStrip((now) => placeReelOutcome(now, won.outcome, STOP));
      setPhase('spinning');
      requestAnimationFrame(() => requestAnimationFrame(() => { setAt(STOP); spinSounds.reel(reelTickTimes(STOP - START, SPIN_MS), SPIN_MS); }));
      later(SPIN_MS + 500, () => {
        setPhase(won.outcome === 'box' ? 'box' : 'prize');
        if (won.outcome === 'box') spinSounds.box(); else if (won.diamonds > 0) spinSounds.win(won.diamonds); else spinSounds.none();
      });
    } finally { setBusy(false); }
  };

  const next = () => {
    const now = client.getQueryData<EntryStatus | null>(['entry-spin', userId]);
    const again = round === 'free' && now && !now.freeDone;
    if (again || (round === 'free' && now && !now.paidDone && now.balance >= now.cost)) {
      setRound(again ? 'free' : 'paid'); setStrip(reelStrip('d5', STRIP, START)); setAt(START); setPhase('idle'); setResult(null); setEquipped(false);
    } else close();
  };
  const skip = async () => {
    if (busy) return;
    setStatus({ paidDone: true }); close();
    try { await supabase.rpc('entry_spin_skip'); } catch { /* The offer may return at the next entry; nothing was charged. */ }
  };
  const openBox = () => { if (phase !== 'box') return; setPhase('opening'); spinSounds.boxOpen(); later(1150, () => { setPhase('card'); spinSounds.card(); }); };
  const equip = async () => {
    if (!card || !userId || busy || equipped) return;
    setBusy(true);
    try { await equipAvatar(userId, footballCardPath(card.id)); await refresh(); setEquipped(true); spinSounds.card(); }
    catch { toast.error(L('Poza nu a putut fi echipată', 'Не удалось установить фото')); }
    finally { setBusy(false); }
  };

  if (!userId || !round || typeof document === 'undefined') return null;
  const reel = phase === 'idle' || phase === 'spinning';
  const days = (n: number) => lang === 'ru' ? `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'дня' : 'дней'}` : `${n} ${n === 1 ? 'zi' : n >= 20 ? 'de zile' : 'zile'}`;
  const paid = round === 'paid';
  return createPortal(<div className="es-gate" role="dialog" aria-modal="true" aria-label={L('Roata zilnică', 'Ежедневное вращение')} style={{ backgroundImage: `url(${bgArt.url})` }}>
    <div className="es-stage" data-phase={phase}>
      {reel && <div className="es-spin">
        {paid && <p className="es-offer">{L('Mai învârți o dată?', 'Крутить ещё раз?')}</p>}
        <div className="es-reel">
          <img className="es-frame" src={frameArt.url} alt="" draggable={false} fetchPriority="high" />
          <div className="es-window">
            <div className="es-strip" style={{ '--at': at, transitionDuration: phase === 'spinning' ? `${SPIN_MS}ms` : '0ms' } as CSSProperties}>
              {strip.map((kind, index) => <div key={index} className="es-cell" data-symbol={kind} data-win={phase === 'spinning' && index === STOP}><Symbol kind={kind} /></div>)}
            </div>
          </div>
        </div>
        <ArtButton long={paid} label={paid ? `${L('ÎNVÂRTE CU', 'КРУТИТЬ ЗА')} ${cost} 💎` : L('ÎNVÂRTE', 'КРУТИТЬ')} disabled={busy || phase !== 'idle'} onClick={() => void spin()} />
        {paid && <div className="es-wallet"><span>{L('Portofelul meu', 'Мой кошелёк')}</span><b>{status.data?.balance ?? 0} 💎</b></div>}
        {paid && phase === 'idle' && <button type="button" className="es-skip" disabled={busy} onClick={() => void skip()}>{L('SKIP', 'ПРОПУСТИТЬ')}<span aria-hidden="true">››</span></button>}
      </div>}

      {phase === 'prize' && result && <div className="es-prize">
        {result.diamonds > 0 ? <>
          <div className="es-crystal" style={{ '--crystal': `url(${result.diamonds >= 10 ? pileArt.url : diamondArt.url})` } as CSSProperties}>
            <span className="es-rays" aria-hidden="true" />
            <img src={result.diamonds >= 10 ? pileArt.url : diamondArt.url} alt="" draggable={false} />
            <span className="es-glint" aria-hidden="true" />
            {SPARKS.map(([left, top], i) => <i key={i} className="es-spark" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
          </div>
          <h2 className="es-amount">+{result.diamonds} 💎</h2>
          <p className="es-note">{L('Diamantele au intrat în portofelul tău', 'Алмазы уже в твоём кошельке')}</p>
        </> : <>
          <div className="es-empty es-none-glass">
            <img src={noneArt.url} alt={L('Fără câștig', 'Без выигрыша')} width={840} height={752} draggable={false} />
            <span className="es-none-shine" aria-hidden="true" />
          </div>
          <h2 className="es-amount es-amount-none">{L('HM, nu ai câștigat nimic', 'ХМ, ты ничего не выиграл')}</h2>
          <p className="es-note">{L('Încearcă mâine', 'Попробуй завтра')}</p>
        </>}
        <ArtButton small label={L('CONTINUĂ', 'ДАЛЕЕ')} onClick={next} />
      </div>}

      {(phase === 'box' || phase === 'opening') && <div className="es-prize">
        <button type="button" className="es-box" data-open={phase === 'opening'} onClick={openBox} aria-label={L('Deschide cutia', 'Открыть ящик')}>
          <span className="es-beam" aria-hidden="true" />
          {phase === 'box' ? <img src={boxArt.url} alt="" draggable={false} /> : <span className="es-shards" aria-hidden="true">
            {SHARDS.map((s, i) => <i key={i} style={{ backgroundImage: `url(${boxArt.url})`, backgroundPosition: `${(s.col / 3) * 100}% ${(s.row / 2) * 100}%`, left: `${s.col * 25}%`, top: `${s.row * 33.34}%`, '--dx': `${s.dx}cqw`, '--dy': `${s.dy}cqw`, '--rot': `${s.rot}deg` } as CSSProperties} />)}
          </span>}
        </button>
        <h2 className="es-amount es-amount-box">{L('Ai primit o cutie!', 'Тебе выпал ящик!')}</h2>
        <p className="es-note">{L('Apasă pe cutie ca să o deschizi', 'Нажми на ящик, чтобы открыть')}</p>
      </div>}

      {phase === 'card' && result?.badge && <div className="es-prize">
        <div className="es-badge">
          <span className="es-beam es-beam-soft" aria-hidden="true" />
          {result.badge === 'vip' ? <VipSeal className="es-badge-art" /> : <VerifiedSeal className="es-badge-art" label={L('Verificat', 'Проверен')} />}
          {SPARKS.map(([left, top], i) => <i key={i} className="es-spark es-spark-gold" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
        </div>
        <h2 className="es-amount es-amount-box">{result.badge === 'vip' ? 'VIP' : L('Verificat', 'Проверен')} · {days(result.days)}</h2>
        <p className="es-note">{L('Apare în profilul tău, lângă FREE FIRE', 'Виден в твоём профиле, рядом с FREE FIRE')}</p>
        <ArtButton small label={L('CONTINUĂ', 'ДАЛЕЕ')} onClick={next} />
      </div>}

      {phase === 'card' && !result?.badge && <div className="es-prize">
        <div className="es-card" data-on={equipped}>
          <span className="es-beam es-beam-soft" aria-hidden="true" />
          {equipped && <span className="es-halo" aria-hidden="true" />}
          {card ? <img src={card.url} alt={card.name} draggable={false} /> : <div className="es-card-missing" />}
          {equipped && SPARKS.map(([left, top], i) => <i key={i} className="es-spark es-spark-gold" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
        </div>
        <h2 className="es-amount es-amount-box">{card?.name ?? L('Poză nouă', 'Новое фото')}</h2>
        {card && <p className="es-credit">Foto: {card.credit}</p>}
        {card && (equipped
          ? <p className="es-equipped" role="status">{L('Este poza ta de profil', 'Теперь это твоё фото профиля')}</p>
          : <ArtButton small label={L('ECHIPEAZĂ', 'УСТАНОВИТЬ')} disabled={busy} onClick={() => void equip()} />)}
        <button type="button" className="es-skip" onClick={next}>{L('CONTINUĂ', 'ДАЛЕЕ')}<span aria-hidden="true">››</span></button>
      </div>}
    </div>
  </div>, document.body);
}
