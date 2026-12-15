import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useGateReport, useGatesSettled } from '@/lib/entry-flow';
import { useEntryPass } from '@/lib/entry-gifts';
import { isGamePath } from '@/lib/feedback';
import { useEntryCover, usePreloadImages } from '@/lib/perf-engine';
import { coinBankKey } from '@/lib/use-coin-bank';
import { cubeSounds, missionSounds, reactSounds } from '@/lib/menu-sounds';
import { FLAME_POSES, GARMENTS, OUTFIT_CELLS, asOutfitResult, asOutfitStatus, cellIndex, hopDelay, hopPath, isGarment, nextSpin, outfitKey, type FlamePose, type Garment, type OutfitResult, type OutfitStatus } from '@/lib/outfit-spin';
import bareFlame from '@/assets/activity-flame.webp';
import boardArt from '@/assets/flame-outfit/hex-board.webp.asset.json';
import coinArt from '@/assets/ticket-cube/ff-coin.webp.asset.json';
import hatArt from '@/assets/flame-outfit/item-hat-clean.png.asset.json';
import scarfArt from '@/assets/flame-outfit/item-scarf-clean.png.asset.json';
import glovesArt from '@/assets/flame-outfit/item-gloves-clean.png.asset.json';
import slippersArt from '@/assets/flame-outfit/item-slippers-clean.png.asset.json';
import fH from '@/assets/flame-outfit/pose-hello-h.webp.asset.json';
import fS from '@/assets/flame-outfit/flame-s.webp.asset.json';
import fG from '@/assets/flame-outfit/flame-g.webp.asset.json';
import fP from '@/assets/flame-outfit/flame-p.webp.asset.json';
import fHS from '@/assets/flame-outfit/pose-hello-hs.webp.asset.json';
import fHG from '@/assets/flame-outfit/pose-hello-hg.webp.asset.json';
import fHP from '@/assets/flame-outfit/pose-hello-hp.webp.asset.json';
import fSG from '@/assets/flame-outfit/flame-sg.webp.asset.json';
import fSP from '@/assets/flame-outfit/flame-sp.webp.asset.json';
import fGP from '@/assets/flame-outfit/flame-gp.webp.asset.json';
import fHSG from '@/assets/flame-outfit/pose-hello-hsg.webp.asset.json';
import fHSP from '@/assets/flame-outfit/pose-hello-hsp.webp.asset.json';
import fHGP from '@/assets/flame-outfit/pose-hello-hgp.webp.asset.json';
import fSGP from '@/assets/flame-outfit/flame-sgp.webp.asset.json';
import hipsHSGP from '@/assets/flame-outfit/pose-hips-hsgp.webp.asset.json';
import diamondHSGP from '@/assets/flame-outfit/pose-diamond-hsgp.webp.asset.json';
import leanHSGP from '@/assets/flame-outfit/pose-lean-hsgp.webp.asset.json';
import fHSGP from '@/assets/flame-outfit/pose-hello-hsgp.webp.asset.json';

const EARLIER = ['spin', 'cube', 'training'] as const;
const ITEM_ART: Record<Garment, string> = { hat: hatArt.url, scarf: scarfArt.url, gloves: glovesArt.url, slippers: slippersArt.url };
/** One finished picture per pose and garment set; a set without its own picture of a pose stands in the greeting. With a hat no fire shows above it. */
const POSE_ART: Record<FlamePose, Record<string, string>> = {
  hello: { h: fH.url, s: fS.url, g: fG.url, p: fP.url, hs: fHS.url, hg: fHG.url, hp: fHP.url, sg: fSG.url, sp: fSP.url, gp: fGP.url, hsg: fHSG.url, hsp: fHSP.url, hgp: fHGP.url, sgp: fSGP.url, hsgp: fHSGP.url },
  hips: { hsgp: hipsHSGP.url },
  diamond: { hsgp: diamondHSGP.url },
  lean: { hsgp: leanHSGP.url },
};
const POSE_NAMES: Record<FlamePose, [string, string]> = {
  hello: ['Salută', 'Привет'], hips: ['Mâinile în șolduri', 'Руки в боки'], diamond: ['Cu diamantul', 'С алмазом'], lean: ['Rezemat de diamant', 'Опёрся на алмаз'],
};
const NAMES: Record<Garment, [string, string]> = {
  hat: ['Căciulă de iarnă', 'Зимняя шапка'], scarf: ['Fular de iarnă', 'Зимний шарф'],
  gloves: ['Mănuși de iarnă', 'Зимние варежки'], slippers: ['Șlapi de iarnă', 'Зимние тапочки'],
};
const SPARKS = [[8, 20], [90, 14], [94, 60], [6, 72], [50, 2], [76, 92]] as const;

export const outfitSpinKey = (userId: string | null | undefined) => ['outfit-spin', userId] as const;
/** The caller's own wheel state and flame wardrobe. */
export async function readOutfit(): Promise<OutfitStatus | null> {
  const { data, error } = await supabase.rpc('outfit_spin_status');
  return error ? null : asOutfitStatus(data);
}
/** What the signed-in player's flame wears; empty while unknown, so the plain flame shows. */
export function useFlameOutfit() {
  const { userId } = useAuth();
  return useQuery({ queryKey: outfitSpinKey(userId), enabled: !!userId, staleTime: 30 * 60_000, retry: false, queryFn: readOutfit });
}
/** The still picture for a set of garments in a pose; null means the plain (animated) flame. */
export const flamePicture = (worn: readonly string[], pose: FlamePose = 'hello'): string | null => { const key = outfitKey(worn); return POSE_ART[pose][key] ?? POSE_ART.hello[key] ?? null; };
/** Poses that have a picture for these garments. */
export const flamePoses = (worn: readonly string[]): FlamePose[] => { const key = outfitKey(worn); return FLAME_POSES.filter((pose) => !!POSE_ART[pose][key]); };

/** Anything inside can be turned all the way round with a finger; display only. */
export function Turnable({ children, className = '', spinKey = 0 }: { children: ReactNode; className?: string; spinKey?: number }) {
  const body = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const set = (next: number) => { angle.current = next; if (body.current) body.current.style.transform = `rotateY(${next}deg)`; };
  // A new `spinKey` shows the figure off with one full turn.
  useEffect(() => {
    if (!spinKey || !body.current) return;
    set(0);
    body.current.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(360deg)' }], { duration: 1300, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
  }, [spinKey]);
  const down = (event: PointerEvent<HTMLDivElement>) => { drag.current = { x: event.clientX, start: angle.current }; try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ } };
  const move = (event: PointerEvent<HTMLDivElement>) => { if (drag.current) set(drag.current.start + (event.clientX - drag.current.x) * 0.9); };
  const up = () => { drag.current = null; };
  return <div className={`of-turn ${className}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <div ref={body} className="of-turn-body">{children}</div>
  </div>;
}

/** The flame as a still figure wearing the given garments. */
export function FlameDoll({ worn, spinKey = 0, className = '' }: { worn: readonly string[]; spinKey?: number; className?: string }) {
  const picture = flamePicture(worn);
  return <Turnable className={className} spinKey={spinKey}>
    <img className={picture ? 'of-doll of-doll-dressed' : 'of-doll'} src={picture ?? bareFlame} alt="" width={640} height={640} draggable={false} />
  </Turnable>;
}

function CellContent({ id, owned }: { id: string; owned: readonly Garment[] }) {
  if (isGarment(id)) return <><img className="of-item" src={ITEM_ART[id]} alt="" width={256} height={256} draggable={false} />{owned.includes(id) && <i className="of-have" aria-hidden="true">✓</i>}</>;
  if (id.startsWith('c')) return <span className="of-coins"><img src={coinArt.url} alt="" width={64} height={64} draggable={false} /><b>×{id.slice(1)}</b></span>;
  const amount = id === 'd999' ? '999' : id === 'd572' ? '572' : '110';
  return <span className="of-gems"><b>{amount}</b><i aria-hidden="true">💎</i></span>;
}

/** After the other entry screens: the hexagon wheel from the owner's picture gives winter clothes for the flame, coins or diamonds. */
export function OutfitSpinGate() {
  const { userId } = useAuth();
  // The owner asked that administrators never get the entry screens, except one-offs prepared for them.
  const pass = useEntryPass('outfit');
  const active = pass.active;
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const inGame = useRouterState({ select: (state) => isGamePath(state.location.pathname) });
  const settled = useGatesSettled(EARLIER);
  const status = useQuery({ queryKey: outfitSpinKey(userId), enabled: active, staleTime: 30 * 60_000, retry: false, refetchOnWindowFocus: true, queryFn: readOutfit });
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<'board' | 'spin' | 'prize'>('board');
  const [lit, setLit] = useState(-1);
  const [result, setResult] = useState<OutfitResult | null>(null);
  const [equip, setEquip] = useState<'offer' | 'busy' | 'done'>('offer');
  const [restarted, setRestarted] = useState(false);
  const [usedFree, setUsedFree] = useState(false);
  const [turn, setTurn] = useState(0);
  const failures = useRef(0);
  const timers = useRef<number[]>([]);
  const clearTimers = () => { timers.current.forEach((id) => { window.clearTimeout(id); window.clearInterval(id); }); timers.current = []; };
  useEffect(() => clearTimers, []);
  const reset = () => { clearTimers(); setStage('board'); setLit(-1); setResult(null); setEquip('offer'); setRestarted(false); };
  useEffect(() => { setOpen(false); reset(); setUsedFree(false); failures.current = 0; }, [userId]);

  const data = status.data ?? null;
  const due = active && !!data?.enabled && !data.freeDone;
  useGateReport('outfit', !userId ? 'idle' : pass.loading || (active && status.isPending) ? 'loading' : open || (due && !inGame) ? 'open' : 'idle');
  // A spin in progress is never interrupted by a refreshed status; the wheel waits for the earlier entry screens.
  useEffect(() => { if (!open && due && settled && !inGame) { setOpen(true); reset(); setUsedFree(false); } }, [open, due, settled, inGame]);

  usePreloadImages(active, [boardArt.url, coinArt.url, ...Object.values(ITEM_ART)]);
  useEntryCover(!!userId && open);
  const later = (ms: number, work: () => void) => { timers.current.push(window.setTimeout(work, ms)); };
  const patch = (next: Partial<OutfitStatus>) => client.setQueryData<OutfitStatus | null>(outfitSpinKey(userId), (now) => (now ? { ...now, ...next } : now));
  const close = () => { setOpen(false); reset(); };

  const offer = data ? nextSpin({ freeDone: data.freeDone || usedFree, paid: data.paid, costs: data.costs }) : null;

  const spin = async () => {
    if (stage !== 'board' || !offer || !data) return;
    const paid = offer.cost > 0;
    if (paid && data.balance < offer.cost) return;
    setStage('spin');
    cubeSounds.tap();
    // The light runs at once; the database decides where it stops.
    let at = lit < 0 ? 0 : lit;
    setLit(at);
    const running = window.setInterval(() => { at = (at + 1) % OUTFIT_CELLS.length; setLit(at); }, 70);
    timers.current.push(running);
    const { data: raw, error } = await supabase.rpc('outfit_spin_take', { _paid: paid });
    window.clearInterval(running);
    const won = error ? null : asOutfitResult(raw);
    if (!won) {
      failures.current += 1;
      setStage('board'); setLit(-1);
      const message = error?.message ?? '';
      if (/Already spun|No more spins|Spin closed/.test(message)) { close(); void status.refetch(); return; }
      if (/Insufficient balance/.test(message)) { void status.refetch(); toast.error(L('Nu ai destule diamante în portofel.', 'В кошельке не хватает алмазов.')); return; }
      toast.error(L('Roata nu a putut porni. Încearcă din nou.', 'Не удалось запустить. Попробуй ещё раз.'));
      // A broken connection must not keep the player out of the app.
      if (failures.current >= 2) { patch({ freeDone: true }); close(); }
      return;
    }
    pass.used();
    if (!paid) setUsedFree(true);
    patch({ ...(paid ? {} : { freeDone: true }), paid: won.paid, balance: won.balance, owned: won.owned });
    if (won.diamonds > 0 || won.cost > 0) void client.invalidateQueries({ queryKey: ['prize-wallet', userId] });
    if (won.coins > 0) void client.invalidateQueries({ queryKey: coinBankKey(userId) });
    const path = hopPath(at, cellIndex(won.outcome, Math.floor(Math.random() * 2)), 1);
    let when = 0;
    path.forEach((cell, i) => { when += hopDelay(i, path.length); later(when, () => { setLit(cell); if (i % 2 === 0 || path.length - i < 11) reactSounds.appear(); }); });
    later(when + 900, () => {
      setResult(won); setEquip('offer'); setStage('prize');
      if (won.item) { reactSounds.dark(); later(350, () => missionSounds.ready()); } else if (won.diamonds > 0) missionSounds.claim(); else reactSounds.clink(0);
      try { navigator.vibrate?.(won.coins > 0 ? 30 : [40, 50, 120]); } catch { /* no vibration on this phone */ }
    });
  };

  const wear = async (item: Garment) => {
    if (equip !== 'offer') return;
    setEquip('busy');
    const list = [...new Set([...(data?.worn ?? []), item])];
    const { data: raw, error } = await supabase.rpc('flame_outfit_wear', { _items: list });
    if (error) { setEquip('offer'); toast.error(L('Nu s-a putut echipa. Încearcă din nou.', 'Не удалось надеть. Попробуй ещё раз.')); return; }
    const answer = (raw ?? {}) as Record<string, unknown>;
    patch({ worn: GARMENTS.filter((name) => list.includes(name)) });
    setRestarted(answer['reset'] === true);
    if (answer['reset'] === true) void client.invalidateQueries({ queryKey: ['activity', userId] });
    setEquip('done'); setTurn((n) => n + 1);
    missionSounds.claim();
  };

  const next = () => {
    cubeSounds.tap();
    const now = client.getQueryData<OutfitStatus | null>(outfitSpinKey(userId));
    const more = now ? nextSpin({ freeDone: true, paid: now.paid, costs: now.costs }) : null;
    if (more) { setStage('board'); setLit(-1); setResult(null); setEquip('offer'); setRestarted(false); } else close();
  };

  if (!userId || !open || !data || typeof document === 'undefined') return null;
  const item = result?.item ?? null;
  const poor = !!offer && offer.cost > 0 && data.balance < offer.cost;
  return createPortal(<div className="of-gate" role="dialog" aria-modal="true" aria-label={L('Garderoba focului', 'Гардероб пламени')}>
    <div className="of-stage" data-stage={stage}>
      <div className="of-open" inert={stage === 'prize'}>
        <h2 className="of-title">{L('GARDEROBA FOCULUI', 'ГАРДЕРОБ ПЛАМЕНИ')}</h2>
        <p className="of-sub">{L('Haine de iarnă pentru focul tău', 'Зимняя одежда для твоего пламени')}</p>
        <div className="of-board">
          <img className="of-board-art" src={boardArt.url} alt="" width={900} height={822} draggable={false} fetchPriority="high" />
          {OUTFIT_CELLS.map((cell, i) => <div key={cell.id} className="of-cell" data-tone={cell.tone} data-cell={cell.id} data-lit={lit === i ? 'true' : undefined}
            style={{ left: `${cell.x}%`, top: `${cell.y}%`, width: `${cell.w}%` } as CSSProperties}>
            <i className="of-glow" aria-hidden="true" />
            <CellContent id={cell.id} owned={data.owned} />
          </div>)}
        </div>
        {offer && <button type="button" className="of-button" disabled={stage !== 'board' || poor} onClick={() => void spin()}>
          {offer.cost > 0 ? L(`ÎNVÂRTE CU ${offer.cost} 💎`, `КРУТИТЬ ЗА ${offer.cost} 💎`) : L('ÎNVÂRTE', 'КРУТИТЬ')}
        </button>}
        {offer && offer.cost > 0 && <>
          <div className="of-wallet"><span>{L('Portofelul meu', 'Мой кошелёк')}</span><b>{data.balance} 💎</b></div>
          {poor && <p className="of-note">{L('Nu ai destule diamante pentru încă o rotire.', 'Не хватает алмазов для ещё одного вращения.')}</p>}
          <button type="button" className="of-skip" disabled={stage !== 'board'} onClick={close}>SKIP</button>
        </>}
      </div>

      {stage === 'prize' && <i className="of-shade" aria-hidden="true" />}
      {stage === 'prize' && result && <div className="of-prize">
        {item ? <>
          <div className="of-figure">
            <span className="of-halo" aria-hidden="true" />
            <FlameDoll worn={equip === 'done' ? data.worn : [...data.worn, item]} spinKey={turn} />
            {SPARKS.map(([left, top], i) => <i key={i} className="of-spark" style={{ '--i': i, left: `${left}%`, top: `${top}%` } as CSSProperties} aria-hidden="true" />)}
          </div>
          <h2 className="of-won">{L(NAMES[item][0], NAMES[item][1])}</h2>
          {equip === 'done' ? <>
            <p className="of-got">{L('Echipat! Trage cu degetul ca să-l rotești.', 'Надето! Проведи пальцем, чтобы повернуть.')}</p>
            {restarted && <p className="of-restart">{L('Focul a pornit din nou: 7 zile la rând = încă 110 💎', 'Пламя запущено заново: 7 дней подряд = ещё 110 💎')}</p>}
            <button type="button" className="of-button of-button-small" onClick={next}>{L('CONTINUĂ', 'ДАЛЕЕ')}</button>
          </> : <>
            <p className="of-got">{L('Ai câștigat o haină pentru focul tău!', 'Ты выиграл одежду для своего пламени!')}</p>
            <button type="button" className="of-button of-button-small" disabled={equip === 'busy'} onClick={() => void wear(item)}>{L('ECHIPEAZĂ', 'НАДЕТЬ')}</button>
            <button type="button" className="of-later" disabled={equip === 'busy'} onClick={next}>{L('Mai târziu', 'Позже')}</button>
          </>}
        </> : <>
          <div className="of-figure of-figure-prize">
            <span className="of-halo" aria-hidden="true" />
            {result.diamonds > 0 ? <span className="of-big-gem" aria-hidden="true">💎</span> : <img className="of-big-coin" src={coinArt.url} alt="" width={256} height={256} draggable={false} />}
          </div>
          <h2 className="of-won of-amount">+{result.diamonds > 0 ? result.diamonds : result.coins}</h2>
          <p className="of-got">{result.diamonds > 0 ? L('Diamantele au intrat în portofelul tău.', 'Алмазы зачислены в твой кошелёк.') : L('Monedele au intrat în banca ta.', 'Монеты упали в твою копилку.')}</p>
          <button type="button" className="of-button of-button-small" onClick={next}>{L('CONTINUĂ', 'ДАЛЕЕ')}</button>
        </>}
      </div>}
    </div>
  </div>, document.body);
}

/** On the flame page: a dressed flame offers its poses in the circles (the clothes sit behind a small switch); otherwise the garments won so far. */
export function FlameWardrobe() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const L = (ro: string, ru: string) => (lang === 'ru' ? ru : ro);
  const client = useQueryClient();
  const outfit = useFlameOutfit();
  const [busy, setBusy] = useState(false);
  const [clothes, setClothes] = useState(false);
  const data = outfit.data;
  if (!data) return null;
  const patch = (next: Partial<OutfitStatus>) => client.setQueryData<OutfitStatus | null>(outfitSpinKey(userId), (now) => (now ? { ...now, ...next } : now));
  const toggle = async (item: Garment) => {
    if (busy) return;
    if (!data.owned.includes(item)) { toast.message(L('Haina aceasta se câștigă la roata de la intrare.', 'Эта вещь выигрывается на колесе при входе.')); return; }
    setBusy(true);
    const list = data.worn.includes(item) ? data.worn.filter((name) => name !== item) : [...data.worn, item];
    const { data: raw, error } = await supabase.rpc('flame_outfit_wear', { _items: list });
    setBusy(false);
    if (error) { toast.error(L('Nu s-a putut schimba. Încearcă din nou.', 'Не удалось изменить. Попробуй ещё раз.')); return; }
    cubeSounds.tap();
    patch({ worn: GARMENTS.filter((name) => list.includes(name)) });
    if (((raw ?? {}) as Record<string, unknown>)['reset'] === true) {
      void client.invalidateQueries({ queryKey: ['activity', userId] });
      toast.success(L('Focul a pornit din nou: 7 zile la rând = încă 110 💎', 'Пламя запущено заново: 7 дней подряд = ещё 110 💎'));
    }
  };
  const pick = async (pose: FlamePose) => {
    if (busy || pose === data.pose) return;
    const before = data.pose;
    // The picture changes at once; a refused save puts the earlier pose back.
    patch({ pose }); cubeSounds.tap(); setBusy(true);
    const { error } = await supabase.rpc('flame_pose_set', { _pose: pose });
    setBusy(false);
    if (error) { patch({ pose: before }); toast.error(L('Nu s-a putut schimba. Încearcă din nou.', 'Не удалось изменить. Попробуй ещё раз.')); }
  };
  const poses = flamePoses(data.worn);
  const posing = poses.length > 1;
  return <div className="of-closet">
    {posing && <div className="of-wardrobe" aria-label={L('Pozele focului', 'Позы пламени')}>
      {poses.map((pose) => <button key={pose} type="button" className="of-hanger of-pose" data-owned="true" data-worn={data.pose === pose ? 'true' : undefined} aria-pressed={data.pose === pose}
        aria-label={L(POSE_NAMES[pose][0], POSE_NAMES[pose][1])} onClick={() => void pick(pose)}>
        <img src={flamePicture(data.worn, pose) ?? bareFlame} alt="" width={640} height={640} draggable={false} />
      </button>)}
    </div>}
    {posing && <button type="button" className="of-closet-switch" aria-expanded={clothes} onClick={() => setClothes((open) => !open)}>{L('Haine', 'Одежда')}</button>}
    {(!posing || clothes) && <div className="of-wardrobe" aria-label={L('Garderoba focului', 'Гардероб пламени')}>
      {GARMENTS.map((item) => {
        const owned = data.owned.includes(item), worn = data.worn.includes(item);
        return <button key={item} type="button" className="of-hanger" data-owned={owned ? 'true' : undefined} data-worn={worn ? 'true' : undefined} aria-pressed={worn} disabled={busy}
          aria-label={L(NAMES[item][0], NAMES[item][1])} onClick={() => void toggle(item)}>
          <img src={ITEM_ART[item]} alt="" width={256} height={256} draggable={false} />
        </button>;
      })}
    </div>}
  </div>;
}
