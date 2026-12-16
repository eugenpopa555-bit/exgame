import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useGateReport, useGatesSettled } from '@/lib/entry-flow';
import { isGamePath } from '@/lib/feedback';
import { useEntryCover, usePreloadImages } from '@/lib/perf-engine';
import { coinBankKey } from '@/lib/use-coin-bank';
import { REEL_EASE, reelTickTimes } from '@/lib/entry-spin';
import { cubeSounds, spinSounds } from '@/lib/menu-sounds';
import { CARDS, RARITY_ONE, STRIP_STOP, afterOpen, asChestResult, asChestStatus, cardOf, chestStrip, nextChest, type CardId, type ChestResult, type ChestStatus } from '@/lib/card-chest';
import coinArt from '@/assets/ticket-cube/ff-coin.webp.asset.json';
import chestArt from '@/assets/cards/chest.webp.asset.json';
import keyArt from '@/assets/cards/key.webp.asset.json';
import flame from '@/assets/cards/flame.webp.asset.json';
import penguin from '@/assets/cards/penguin.webp.asset.json';
import runner from '@/assets/cards/runner.webp.asset.json';
import puzzle from '@/assets/cards/puzzle.webp.asset.json';
import coin from '@/assets/cards/coin.webp.asset.json';
import dragon from '@/assets/cards/dragon.webp.asset.json';
import racer from '@/assets/cards/racer.webp.asset.json';
import king from '@/assets/cards/king.webp.asset.json';
import golem from '@/assets/cards/golem.webp.asset.json';
import hunter from '@/assets/cards/hunter.webp.asset.json';
import queen from '@/assets/cards/queen.webp.asset.json';
import gold from '@/assets/cards/gold.webp.asset.json';

const EARLIER = ['spin', 'cube', 'training', 'outfit'] as const;
const ROLL_MS = 4600;
export const CARD_ART: Record<CardId, string> = { flame: flame.url, penguin: penguin.url, runner: runner.url, puzzle: puzzle.url, coin: coin.url, dragon: dragon.url, racer: racer.url, king: king.url, golem: golem.url, hunter: hunter.url, queen: queen.url, gold: gold.url };
export const chestImage = chestArt.url;
export const cardCoinImage = coinArt.url;
const SPARKS = [[8, 16], [90, 12], [95, 58], [5, 66], [50, 0], [78, 94], [22, 96]] as const;

export const cardChestKey = (userId: string | null | undefined) => ['card-chest', userId] as const;
/** The caller's own chest state and album. */
export async function readCardChest(): Promise<ChestStatus | null> {
  const { data, error } = await supabase.rpc('card_chest_status');
  return error ? null : asChestStatus(data);
}
export function useCardChest(enabled = true) {
  const { userId } = useAuth();
  return useQuery({ queryKey: cardChestKey(userId), enabled: !!userId && enabled, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: true, queryFn: readCardChest });
}

/** One collectible card: the picture in a frame coloured by rarity; a card not owned yet shows only its dimmed outline. */
export function CardFace({ id, locked = false, copies = 0, className = '', style }: { id: CardId; locked?: boolean; copies?: number; className?: string; style?: CSSProperties }) {
  const { lang } = useI18n();
  const card = cardOf(id);
  return <span className={`kc-card ${locked ? 'kc-card-locked' : ''} ${className}`} data-rarity={card.rarity} style={style}>
    <img src={CARD_ART[id]} alt="" width={552} height={736} draggable={false} decoding="async" />
    <b className="kc-card-name">{locked ? '???' : card.name[lang === 'ru' ? 1 : 0]}</b>
    {copies > 1 && <i className="kc-card-copies">×{copies}</i>}
  </span>;
}

/**
 * The chest screen: a key opens it, the cards roll past a pointer and stop on the card the database chose.
 * Used by the daily entry screen and by the Album page; the browser only animates the returned card.
 */
export function ChestOpener({ status, onClose, entry = false }: { status: ChestStatus; onClose: (failed?: boolean) => void; entry?: boolean }) {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const go = useNavigate();
  const [phase, setPhase] = useState<'closed' | 'rolling' | 'reveal'>('closed');
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<ChestResult | null>(null);
  const [strip, setStrip] = useState<CardId[]>([]);
  const rail = useRef<HTMLDivElement>(null);
  const failures = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((id) => window.clearTimeout(id)); }, []);
  useEntryCover(true);

  const offer = nextChest(status);
  const open = async () => {
    if (busy || !offer || phase === 'rolling') return;
    if (offer.paid && status.coins < offer.cost) { toast.error(L('Nu ai destule monede în bancă.', 'В банке не хватает монет.')); return; }
    setBusy(true);
    spinSounds.press();
    try {
      const { data, error } = await supabase.rpc('card_chest_open', { _paid: offer.paid });
      const result = error ? null : asChestResult(data);
      if (!result) {
        failures.current += 1;
        const message = error?.message ?? '';
        if (/Already opened|Chest closed|No more chests/.test(message)) { void client.invalidateQueries({ queryKey: cardChestKey(userId) }); onClose(true); return; }
        toast.error(/Not enough coins/.test(message) ? L('Nu ai destule monede în bancă.', 'В банке не хватает монет.') : L('Cufărul nu s-a putut deschide. Încearcă din nou.', 'Не удалось открыть сундук. Попробуй ещё раз.'));
        // A broken connection must not keep the player out of the app.
        if (failures.current >= 2) onClose(true);
        return;
      }
      client.setQueryData<ChestStatus | null>(cardChestKey(userId), (now) => (now ? afterOpen(now, result) : now));
      void client.invalidateQueries({ queryKey: coinBankKey(userId) });
      setWon(result);
      setStrip(chestStrip(result.card));
      setPhase('rolling');
      cubeSounds.shatter();
    } finally { setBusy(false); }
  };

  // The strip moves once, by transform only; every tick of sound is scheduled before it starts.
  useEffect(() => {
    if (phase !== 'rolling' || !won) return;
    const el = rail.current, first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const step = first.offsetWidth + (Number.parseFloat(getComputedStyle(el).columnGap) || 0);
    const move = el.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-step * STRIP_STOP}px,0,0)` }], { duration: ROLL_MS, easing: `cubic-bezier(${REEL_EASE.join(',')})`, fill: 'forwards' });
    spinSounds.reel(reelTickTimes(STRIP_STOP, ROLL_MS), ROLL_MS);
    const id = window.setTimeout(() => {
      setPhase('reveal');
      if (won.rarity === 'common') spinSounds.card(); else spinSounds.win(won.rarity === 'rare' ? 5 : 10);
      try { navigator.vibrate?.(won.rarity === 'common' ? 30 : [30, 50, 120]); } catch { /* no vibration on this phone */ }
    }, ROLL_MS + 450);
    timers.current.push(id);
    return () => { move.cancel(); window.clearTimeout(id); };
  }, [phase, won]);

  if (typeof document === 'undefined') return null;
  const card = won ? cardOf(won.card) : null;
  return createPortal(<div className="kc-gate" role="dialog" aria-modal="true" aria-label={L('Cufărul cu cheie', 'Сундук с ключом')}>
    {phase === 'closed' && <div className="kc-stage">
      <h2 className="kc-title">{L('CUFĂRUL ZILEI', 'СУНДУК ДНЯ')}</h2>
      <p className="kc-sub">{L('Deschide-l cu cheia și vezi ce carte îți cade pentru album.', 'Открой его ключом и узнай, какая карта выпадет в альбом.')}</p>
      <button type="button" className="kc-chest" disabled={busy || !offer} onClick={() => void open()} aria-label={L('Deschide cufărul', 'Открыть сундук')}>
        <img src={chestArt.url} alt="" width={512} height={504} draggable={false} fetchPriority="high" />
        <img className="kc-key" src={keyArt.url} alt="" width={512} height={508} draggable={false} />
      </button>
      {offer
        ? <button type="button" className="kc-button" disabled={busy} onClick={() => void open()}>
          {offer.paid ? <>{L('DESCHIDE CU', 'ОТКРЫТЬ ЗА')} {offer.cost} <img src={coinArt.url} alt={L('monede', 'монет')} width={64} height={64} draggable={false} /></> : L('DESCHIDE CU CHEIA', 'ОТКРЫТЬ КЛЮЧОМ')}
        </button>
        : <p className="kc-sub">{L('Azi ai deschis toate cuferele. Revino mâine!', 'Сегодня все сундуки открыты. Возвращайся завтра!')}</p>}
      {offer?.paid && <p className="kc-wallet"><img src={coinArt.url} alt="" width={64} height={64} draggable={false} />{L('Banca mea', 'Мой банк')}: <b>{status.coins}</b></p>}
      {(!entry || offer?.paid || !offer) && <button type="button" className="kc-skip" onClick={() => onClose()}>{entry ? 'SKIP' : L('ÎNCHIDE', 'ЗАКРЫТЬ')}</button>}
    </div>}

    {phase === 'rolling' && <div className="kc-stage">
      <div className="kc-roll" aria-hidden="true">
        <i className="kc-pointer" />
        <div ref={rail} className="kc-rail">{strip.map((id, i) => <CardFace key={i} id={id} className="kc-roll-card" />)}</div>
      </div>
    </div>}

    {phase === 'reveal' && won && card && <div className="kc-stage kc-reveal" data-rarity={card.rarity}>
      <p className="kc-rarity">{RARITY_ONE[card.rarity][lang === 'ru' ? 1 : 0]}</p>
      <div className="kc-prize">
        <span className="kc-rays" aria-hidden="true" />
        <CardFace id={won.card} className="kc-big" />
        {SPARKS.map(([left, top], i) => <i key={i} className="kc-spark" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
      </div>
      <h2 className="kc-title">{won.duplicate ? L('O aveai deja', 'Такая уже есть') : L('CARTE NOUĂ!', 'НОВАЯ КАРТА!')}</h2>
      {won.duplicate
        ? <p className="kc-sub kc-back">+{won.coins} <img src={coinArt.url} alt={L('monede', 'монет')} width={64} height={64} draggable={false} /> {L('în bancă', 'в банк')}</p>
        : <p className="kc-sub">{L('A intrat în albumul tău.', 'Она добавлена в твой альбом.')}</p>}
      {offer && <button type="button" className="kc-button kc-button-again" disabled={busy} onClick={() => { setPhase('closed'); setWon(null); }}>
        {L('ÎNCĂ UN CUFĂR', 'ЕЩЁ СУНДУК')} · {offer.cost} <img src={coinArt.url} alt={L('monede', 'монет')} width={64} height={64} draggable={false} />
      </button>}
      {entry && <button type="button" className="kc-ghost" onClick={() => { onClose(); void go({ to: '/album' }); }}>{L('VEZI ALBUMUL', 'ОТКРЫТЬ АЛЬБОМ')}</button>}
      <button type="button" className="kc-skip" onClick={() => onClose()}>{L('CONTINUĂ', 'ДАЛЕЕ')}</button>
    </div>}
  </div>, document.body);
}

/** Once per day, after the other entry screens, a signed-in player opens the key chest; administrators skip it and open theirs from the Album. */
export function CardChestGate() {
  const { userId, profile, isAdmin } = useAuth();
  const active = !!userId && !!profile && !isAdmin;
  const client = useQueryClient();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const onAlbum = useRouterState({ select: (state) => state.location.pathname === '/album' });
  const status = useCardChest(active);
  const settled = useGatesSettled(EARLIER);
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [userId]);
  const waiting = active && !!status.data?.enabled && !status.data.freeDone;
  useGateReport('chest', !userId ? 'idle' : !profile || (active && status.isPending) ? 'loading' : open || (waiting && !inGame && !onAlbum) ? 'open' : 'idle');
  useEffect(() => { if (!open && waiting && settled && !inGame && !onAlbum) setOpen(true); }, [open, waiting, settled, inGame, onAlbum]);
  usePreloadImages(active && waiting, [chestArt.url, keyArt.url, ...CARDS.map((card) => CARD_ART[card.id])]);
  if (!open || !status.data) return null;
  return <ChestOpener entry status={status.data} onClose={(failed) => {
    // After a failure the chest is not offered again in this visit; the Album still has it.
    if (failed) client.setQueryData<ChestStatus | null>(cardChestKey(userId), (now) => (now ? { ...now, freeDone: true } : now));
    setOpen(false);
  }} />;
}
