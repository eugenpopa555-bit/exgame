import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';
import { ChevronDown, ChevronUp, Hand, Music2, Pointer, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useWheelWinners } from '@/hooks/use-wheel-winners';
import { guideDone, markGuideDone } from '@/lib/guide-seen';
import { menuSounds, menuSoundsEnabled, setMenuSounds, suspendMenuSounds, MENU_SOUNDS_EVENT } from '@/lib/menu-sounds';
import { PRIZE_WALLET_OPEN, type WalletOpenRequest } from '@/lib/prize-rewards';
import { AUTO_ROTATE_MS, IDLE_RESUME_MS, RADIAL_GUIDE_KEY, RADIAL_HOLD_GUIDE_KEY, RADIAL_IDS, LAUNCHER_SPOT_DEFAULT, arcGeometry, centerIndex, isTap, launcherPixels, launcherSpot, parseLauncherSpot, releaseTarget, slotLook, slotOffset, type LauncherSpot, type RadialId } from '@/lib/radial-menu';
import launcher from '@/assets/menu-launcher.webp.asset.json';
import shopIcon from '@/assets/menu-shop-neon.png.asset.json';
import gamingIcon from '@/assets/menu-gaming-neon.png.asset.json';
import sensiIcon from '@/assets/sensi-skull.png.asset.json';
import calendarIcon from '@/assets/activity-calendar.asset.json';
import postsIcon from '@/assets/social-entry.png.asset.json';
import aiLogo from '@/assets/ex-ai-logo.webp.asset.json';
import ticketIcon from '@/assets/ticket-cube/ff-ticket.webp.asset.json';
import flameIcon from '@/assets/missions/menu-flame.webp.asset.json';
import bankIcon from '@/assets/coin-bank/coin-bank.webp.asset.json';
import albumIcon from '@/assets/cards/chest.webp.asset.json';
import { AI_HOLD_MS, askExAi } from '@/components/exai/AiExplain';

export const ACTIVITY_OPEN = 'exg:open-activity-calendar';
export const FLAME_OPEN = 'exg:open-activity-flame';

const NAMES: Record<RadialId, [string, string]> = {
  shop: ['Magazin', 'Магазин'],
  gaming: ['Gaming', 'Игры'],
  sensi: ['FF Sensitivity', 'FF Sensitivity'],
  calendar: ['Calendar', 'Календарь'],
  flame: ['Flacără', 'Пламя'],
  posts: ['Postări', 'Посты'],
  wallet: ['Portofel', 'Кошелёк'],
  tickets: ['Cartonașe', 'Билеты'],
  bank: ['Bancă', 'Банк'],
  album: ['Album', 'Альбом'],
  music: ['YouTube Music', 'YouTube Music'],
  ai: ['EX AI', 'EX AI'],
};
const COUNT = RADIAL_IDS.length;
const ICON = 68;
// Only a few names ride the rail, evenly spaced, so the line stays calm and light to draw.
const TRAIN_CARS = [0, 1, 2];
const TRAIN_SPEED = 0.03;
const ART: Partial<Record<RadialId, string>> = { shop: shopIcon.url, gaming: gamingIcon.url, sensi: sensiIcon.url, calendar: calendarIcon.url, flame: flameIcon.url, posts: postsIcon.url, tickets: ticketIcon.url, bank: bankIcon.url, album: albumIcon.url };
/** The crystal glint follows the artwork's own outline; glass tiles and the round photo use their shape instead. */
const shineStyle = (id: RadialId, i: number): CSSProperties => ({ '--radial-shine-delay': `${-i * 0.55}s`, ...(id === 'ai' ? { '--radial-mask': `url(${aiLogo.url})` } : ART[id] && id !== 'posts' ? { '--radial-mask': `url(${ART[id]})` } : {}) } as CSSProperties);

function ItemArt({ id }: { id: RadialId }) {
  if (id === 'wallet') return <span className="radial-glass radial-glass-gold"><Wallet /></span>;
  if (id === 'music') return <span className="radial-glass radial-glass-red"><Music2 /></span>;
  if (id === 'ai') return <img src={aiLogo.url} alt="" draggable={false} width={138} height={48} className="radial-art-wide" />;
  const src = ART[id] ?? postsIcon.url;
  return <img src={src} alt="" draggable={false} width={ICON} height={ICON} className={id === 'posts' ? 'radial-art-round' : id === 'tickets' ? 'radial-art-ticket' : id === 'bank' || id === 'album' ? 'radial-art-bank' : id === 'flame' ? 'radial-art-flame' : ''} />;
}

/** The single Home floating button, its rotating hint and the semicircular menu. Mounted on Home only. */
export function HomeRadialMenu() {
  const { userId } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const go = useNavigate();
  const { unseen } = useWheelWinners();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [guide, setGuide] = useState(false);
  // Taught after the swipe guide: the lit button must be held until EX AI opens.
  const [holdGuide, setHoldGuide] = useState(false);
  const [nudge, setNudge] = useState(0);
  const [center, setCenter] = useState(0);
  const [hint, setHint] = useState(0);

  const stage = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const arc = useRef<SVGPathElement>(null);
  const arcGlow = useRef<SVGPathElement>(null);
  const arcRail = useRef<SVGPathElement>(null);
  const trainPath = useRef<SVGPathElement>(null);
  const arcCore = useRef<SVGPathElement>(null);
  const arcFlow = useRef<SVGPathElement>(null);
  const cars = useRef<(SVGTextPathElement | null)[]>([]);
  const light = useRef<SVGCircleElement>(null);
  const halo = useRef<SVGCircleElement>(null);
  const pos = useRef(0);
  const speed = useRef(0);
  const manual = useRef(false);
  const lastTouch = useRef(0);
  const frame = useRef(0);
  const tween = useRef<{ from: number; to: number; start: number; ms: number } | null>(null);
  const drag = useRef<{ x: number; y: number; pos: number; lastY: number; lastT: number; moved: boolean; item: RadialId | null; backdrop: boolean; held: boolean } | null>(null);
  const holdTimer = useRef<number | null>(null);
  const stopHold = () => { if (holdTimer.current !== null) { window.clearTimeout(holdTimer.current); holdTimer.current = null; } };
  const marks = useRef({ quarter: 0, center: 0 });
  // The launcher can be dragged anywhere; only its place on this device is remembered.
  const spotKey = `ex-radial-launcher-spot:${userId ?? ''}`;
  const [spot, setSpot] = useState<LauncherSpot>(LAUNCHER_SPOT_DEFAULT);
  const [view, setView] = useState<{ w: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState(0);
  const holder = useRef<HTMLDivElement>(null);
  const carry = useRef<{ pointer: number; x: number; y: number; ox: number; oy: number; size: number; moved: boolean; spot: LauncherSpot } | null>(null);
  const skipClick = useRef(false);
  useEffect(() => {
    try { setSpot(parseLauncherSpot(localStorage.getItem(spotKey)) ?? LAUNCHER_SPOT_DEFAULT); } catch { setSpot(LAUNCHER_SPOT_DEFAULT); }
    const resize = () => setView({ w: window.innerWidth, h: window.innerHeight });
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [spotKey]);
  const guideRef = useRef(false);
  guideRef.current = guide;
  const holdGuideRef = useRef(false);
  holdGuideRef.current = holdGuide;

  const draw = useCallback(() => {
    const el = stage.current; if (!el) return;
    const g = arcGeometry(el.clientWidth, el.clientHeight);
    arc.current?.setAttribute('d', g.path);
    arcGlow.current?.setAttribute('d', g.path);
    for (const node of [arcRail.current, trainPath.current, arcCore.current, arcFlow.current]) node?.setAttribute('d', g.path);
    const p = pos.current;
    RADIAL_IDS.forEach((_, i) => {
      const node = items.current[i]; if (!node) return;
      const o = slotOffset(i, p, COUNT), look = slotLook(o), at = g.point(o * g.step);
      node.style.transform = `translate3d(${at.x - ICON / 2}px, ${at.y - ICON / 2}px, 0) scale(${look.scale})`;
      node.style.opacity = String(look.opacity);
      node.style.zIndex = String(10 - Math.round(Math.abs(o) * 2));
      node.style.pointerEvents = look.opacity > 0.4 ? 'auto' : 'none';
      node.tabIndex = look.opacity > 0.4 ? 0 : -1;
      node.classList.toggle('is-center', Math.abs(o) < 0.35);
    });
    // The travelling light follows rotation direction and brightens with speed.
    const span = g.maxAngle * 0.92;
    const phase = ((((-p * g.step * 1.6) + span) % (2 * span)) + 2 * span) % (2 * span) - span;
    const at = g.point(phase), mid = g.point(0);
    const energy = Math.min(1, Math.abs(speed.current) / 4);
    if (light.current) { light.current.setAttribute('cx', String(at.x)); light.current.setAttribute('cy', String(at.y)); light.current.style.opacity = String(0.3 + energy * 0.7); light.current.setAttribute('r', String(7 + energy * 9)); }
    if (halo.current) { halo.current.setAttribute('cx', String(mid.x)); halo.current.setAttribute('cy', String(mid.y)); }
    const c = centerIndex(p, COUNT);
    setCenter((old) => (old === c ? old : c));
    if (manual.current) {
      const quarter = Math.floor(p * 4), mark = Math.round(p);
      if (mark !== marks.current.center) menuSounds.click();
      else if (quarter !== marks.current.quarter) menuSounds.ratchet(speed.current);
      marks.current = { quarter, center: mark };
    } else marks.current = { quarter: Math.floor(p * 4), center: Math.round(p) };
  }, []);

  const run = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const tick = (now: number) => {
      const t = tween.current; if (!t) { speed.current = 0; draw(); return; }
      const k = Math.min(1, (now - t.start) / t.ms), eased = 1 - Math.pow(1 - k, 3);
      const next = t.from + (t.to - t.from) * eased;
      speed.current = (next - pos.current) * 60;
      pos.current = next;
      draw();
      if (k < 1) frame.current = requestAnimationFrame(tick);
      else { tween.current = null; speed.current = 0; manual.current = false; draw(); }
    };
    frame.current = requestAnimationFrame(tick);
  }, [draw]);

  const glide = useCallback((to: number, ms: number) => { tween.current = { from: pos.current, to, start: performance.now(), ms }; run(); }, [run]);

  const close = useCallback((silent = false) => {
    if (!silent) menuSounds.close();
    setClosing(true);
    window.setTimeout(() => { setOpen(false); setClosing(false); setGuide(false); setHoldGuide(false); suspendMenuSounds(); }, 220);
  }, []);

  const act = useCallback((id: RadialId) => {
    menuSounds.select();
    close(true);
    if (id === 'shop') void go({ to: '/shop' });
    else if (id === 'gaming') void go({ to: '/gaming' });
    else if (id === 'sensi') void go({ to: '/sensi' });
    else if (id === 'posts') void go({ to: '/stiri' });
    else if (id === 'music') void go({ to: '/muzica' });
    else if (id === 'ai') void go({ to: '/ai' });
    else if (id === 'tickets') void go({ to: '/cartonase' });
    else if (id === 'bank') void go({ to: '/banca' });
    else if (id === 'album') void go({ to: '/album' });
    else if (id === 'calendar') window.dispatchEvent(new Event(ACTIVITY_OPEN));
    else if (id === 'flame') window.dispatchEvent(new Event(FLAME_OPEN));
    else window.dispatchEvent(new CustomEvent<WalletOpenRequest>(PRIZE_WALLET_OPEN, { detail: { guided: true, withdrawTrigger: false } }));
  }, [close, go]);

  // Hint beside the button: one name at a time, paused while the menu is open.
  useEffect(() => {
    if (open) return;
    const id = window.setInterval(() => { if (!document.hidden) setHint((v) => (v + 1) % COUNT); }, 2600);
    return () => window.clearInterval(id);
  }, [open]);

  // Menu lifetime: timers, resize and keyboard exist only while it is open.
  useEffect(() => {
    if (!open) return;
    pos.current = Math.round(pos.current); manual.current = false; lastTouch.current = 0;
    draw();
    let flip = 1;
    const auto = window.setInterval(() => {
      if (document.hidden || drag.current || tween.current) return;
      if (holdGuideRef.current) return;
      if (guideRef.current) { flip = -flip; glide(Math.round(pos.current) + flip, 900); return; }
      if (performance.now() - lastTouch.current < IDLE_RESUME_MS) return;
      glide(Math.round(pos.current) + 1, 750);
    }, guide ? 1500 : AUTO_ROTATE_MS);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); lastTouch.current = performance.now(); manual.current = true; glide(Math.round(pos.current) + (e.key === 'ArrowDown' ? 1 : -1), 320); }
    };
    window.addEventListener('resize', draw);
    window.addEventListener('keydown', key);
    return () => { window.clearInterval(auto); window.removeEventListener('resize', draw); window.removeEventListener('keydown', key); cancelAnimationFrame(frame.current); tween.current = null; drag.current = null; };
  }, [open, guide, draw, glide, close]);

  // The names travel along the rail like a train for as long as the menu is open.
  useEffect(() => {
    if (!open) return;
    const path = trainPath.current; if (!path) return;
    let total = 0, lead = 0, raf = 0, alive = true;
    const place = (travel: number) => {
      if (total <= 0) return;
      const gap = total / TRAIN_CARS.length;
      cars.current.forEach((node, i) => node?.setAttribute('startOffset', String(((((i * gap - travel) % total) + total) % total) - lead)));
    };
    const measure = () => {
      if (!alive) return;
      const word = cars.current[0]?.getComputedTextLength() ?? 0;
      lead = word + 24; total = path.getTotalLength() + lead + 24;
      place(0);
    };
    measure();
    void document.fonts.ready.then(measure);
    window.addEventListener('resize', measure);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const tick = (now: number) => { place((now - start) * TRAIN_SPEED); raf = requestAnimationFrame(tick); };
    if (!still) raf = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', measure); };
  }, [open]);

  useEffect(() => () => { suspendMenuSounds(); if (holdTimer.current !== null) window.clearTimeout(holdTimer.current); }, []);

  const names = useMemo(() => RADIAL_IDS.map((id) => NAMES[id][ru ? 1 : 0]), [ru]);
  if (!userId) return null;

  const openMenu = () => {
    const first = !guideDone(RADIAL_GUIDE_KEY);
    setGuide(first);
    setHoldGuide(!first && !guideDone(RADIAL_HOLD_GUIDE_KEY));
    setNudge(0);
    setOpen(true);
    menuSounds.open();
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (guide || target.closest('[data-radial-ui]')) return;
    const item = target.closest<HTMLElement>('[data-radial]')?.dataset['radial'] as RadialId | undefined;
    cancelAnimationFrame(frame.current); tween.current = null;
    lastTouch.current = performance.now();
    drag.current = { x: e.clientX, y: e.clientY, pos: pos.current, lastY: e.clientY, lastT: performance.now(), moved: false, item: item ?? null, backdrop: !item, held: false };
    stopHold();
    // Holding a finger on a button asks EX AI what it does instead of opening it.
    if (item) holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      const d = drag.current; if (!d || d.moved || d.item !== item) return;
      d.held = true;
      if (holdGuideRef.current) markGuideDone(RADIAL_HOLD_GUIDE_KEY);
      try { navigator.vibrate?.(18); } catch { /* Vibration is optional. */ }
      close(true);
      askExAi(item);
    }, AI_HOLD_MS);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current, el = stage.current; if (!d || !el) return;
    if (!d.moved && isTap(e.clientX - d.x, e.clientY - d.y)) return;
    stopHold();
    d.moved = true; manual.current = true;
    if (holdGuideRef.current) return;
    const slot = el.clientHeight * 0.29, now = performance.now();
    const next = d.pos - (e.clientY - d.y) / slot;
    const dt = Math.max(8, now - d.lastT);
    speed.current = speed.current * 0.6 + (((d.lastY - e.clientY) / slot) / dt) * 1000 * 0.4;
    d.lastY = e.clientY; d.lastT = now; pos.current = next; lastTouch.current = now;
    draw();
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    stopHold();
    const d = drag.current; drag.current = null; if (!d || d.held) return;
    lastTouch.current = performance.now();
    if (holdGuideRef.current) { if (!d.item && !d.moved && e.type === 'pointerup') close(); else setNudge((v) => v + 1); return; }
    if (!d.moved) { if (d.item) act(d.item); else if (e.type === 'pointerup') close(); return; }
    const stale = performance.now() - d.lastT > 90;
    const to = releaseTarget(pos.current, stale ? 0 : speed.current);
    glide(to, 320 + 170 * Math.abs(to - pos.current));
  };

  const size = view ? Math.min(55, Math.max(45, view.w * 0.13)) : 52;
  const at = view ? launcherPixels(spot, view.w, view.h, size) : null;
  const endCarry = (e: ReactPointerEvent<HTMLButtonElement>, save: boolean) => {
    const c = carry.current; if (!c || c.pointer !== e.pointerId) return;
    carry.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!c.moved) return;
    setDragging(false); setDropped((v) => v + 1); setSpot(c.spot);
    if (save) { try { localStorage.setItem(spotKey, JSON.stringify(c.spot)); } catch { /* Storage is optional. */ } }
  };

  return <>
    {at && view && <div ref={holder} className={`radial-launcher ${open ? 'is-open' : ''} ${dragging ? 'is-dragging' : ''} ${at.x + size / 2 < view.w / 2 ? 'is-left' : ''}`} style={{ transform: `translate3d(${at.x}px, ${at.y}px, 0)` }}>
      {!open && !dragging && <span key={`hint-${hint}`} className="radial-hint" aria-hidden="true">{names[hint]}</span>}
      <button key={`drop-${dropped}`} type="button" className={`radial-launcher-button radial-shine ${dropped ? 'is-dropped' : ''}`} style={{ width: size, height: size, '--radial-mask': `url(${launcher.url})` } as CSSProperties} aria-label={ru ? 'Меню функций' : 'Meniul funcțiilor'} aria-expanded={open}
        onClick={() => { if (skipClick.current) { skipClick.current = false; return; } openMenu(); }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          skipClick.current = false;
          carry.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, ox: at.x, oy: at.y, size, moved: false, spot };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const c = carry.current; if (!c || c.pointer !== e.pointerId) return;
          const dx = e.clientX - c.x, dy = e.clientY - c.y;
          if (!c.moved) { if (isTap(dx, dy)) return; c.moved = true; skipClick.current = true; setDragging(true); }
          c.spot = launcherSpot(c.ox + dx, c.oy + dy, window.innerWidth, window.innerHeight, c.size);
          const next = launcherPixels(c.spot, window.innerWidth, window.innerHeight, c.size);
          if (holder.current) holder.current.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
        }}
        onPointerUp={(e) => endCarry(e, true)}
        onPointerCancel={(e) => endCarry(e, true)}>
        <img src={launcher.url} alt="" width={52} height={52} draggable={false} />
        {unseen > 0 && <span className="radial-dot" aria-label={ru ? 'Новые победители' : 'Câștigători noi'} />}
      </button>
    </div>}
    {open && createPortal(<div className={`radial-overlay ${closing ? 'is-closing' : ''}`} role="dialog" aria-modal="true" aria-label={ru ? 'Меню функций' : 'Meniul funcțiilor'}>
      <div ref={stage} className={`radial-stage ${holdGuide ? 'is-hold-guide' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <svg className="radial-arc" aria-hidden="true">
          <defs>
            <linearGradient id="radial-line" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--radial-blue)" /><stop offset=".5" stopColor="var(--radial-violet)" /><stop offset="1" stopColor="var(--radial-blue)" /></linearGradient>
            <radialGradient id="radial-spot"><stop offset="0" stopColor="var(--radial-white)" /><stop offset=".35" stopColor="var(--radial-blue)" /><stop offset="1" stopColor="transparent" /></radialGradient>
            <radialGradient id="radial-halo"><stop offset="0" stopColor="var(--radial-violet)" stopOpacity=".55" /><stop offset="1" stopColor="transparent" /></radialGradient>
          </defs>
          <circle ref={halo} r="78" fill="url(#radial-halo)" />
          <path ref={arcGlow} className="radial-arc-glow" fill="none" stroke="url(#radial-line)" />
          <path ref={arc} className="radial-arc-line" fill="none" stroke="url(#radial-line)" />
          <path ref={arcRail} className="radial-arc-rail" fill="none" />
          <circle ref={light} r="8" fill="url(#radial-spot)" />
        </svg>
        {/* Its own layer: the moving names never force the blurred glow underneath to be redrawn. */}
        <svg className="radial-arc radial-arc-train" aria-hidden="true">
          <path ref={arcCore} className="radial-arc-core" fill="none" />
          <path ref={arcFlow} className="radial-arc-flow" fill="none" />
          <path ref={trainPath} id="radial-rail" fill="none" />
          {TRAIN_CARS.map((i) => <text key={i} className="radial-arc-text" dy="0.36em"><textPath ref={(node) => { cars.current[i] = node; }} href="#radial-rail" startOffset="-999">EX GAME</textPath></text>)}
        </svg>
        {RADIAL_IDS.map((id, i) => <button key={id} type="button" data-radial={id} ref={(node) => { items.current[i] = node; }} className={`radial-item radial-shine ${id === 'posts' ? 'radial-shine-round' : id === 'ai' ? 'radial-shine-wide' : ART[id] ? '' : 'radial-shine-tile'}`} style={shineStyle(id, i)} aria-label={names[i]}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (holdGuide) { markGuideDone(RADIAL_HOLD_GUIDE_KEY); close(true); askExAi(id); } else act(id); } }}>
          <ItemArt id={id} />
          {holdGuide && <span className="radial-hold-finger" aria-hidden="true"><Pointer /></span>}
          {id === 'gaming' && unseen > 0 && <span className="radial-dot" />}
        </button>)}
        <p key={center} className="radial-label" aria-live="polite">{names[center]}</p>
        <Button data-radial-ui variant="ghost" size="icon" className="radial-close" aria-label={ru ? 'Закрыть' : 'Închide'} onClick={() => close()}><X /></Button>
        {guide && <div data-radial-ui className="radial-guide">
          <div className="radial-guide-hand" aria-hidden="true"><ChevronUp className="radial-guide-arrow" /><Hand /><ChevronDown className="radial-guide-arrow radial-guide-arrow-down" /></div>
          <div className="radial-guide-card">
            <h2>{ru ? 'Открой все функции!' : 'Descoperă toate funcțiile!'}</h2>
            <p>{ru ? 'Проведи вверх или вниз, чтобы вращать меню. Нажми на нужный значок, чтобы открыть функцию.' : 'Glisează în sus sau în jos pentru a roti meniul. Apasă pe iconița dorită pentru a deschide funcția.'}</p>
            <Button className="w-full" onClick={() => { markGuideDone(RADIAL_GUIDE_KEY); setGuide(false); setHoldGuide(!guideDone(RADIAL_HOLD_GUIDE_KEY)); lastTouch.current = performance.now(); }}>{ru ? 'Понятно' : 'Am înțeles'}</Button>
          </div>
        </div>}
        {holdGuide && <div className="radial-hold">
          <div key={nudge} className={`radial-guide-card ${nudge > 0 ? 'is-nudge' : ''}`} role="status">
            <h2>{ru ? 'Удерживай палец' : 'Ține apăsat'}</h2>
            <p>{ru ? 'Удерживай палец на подсвеченном значке — EX AI объяснит, что это такое.' : 'Ține degetul apăsat pe iconița luminată, iar EX AI îți explică ce înseamnă.'}</p>
          </div>
        </div>}
      </div>
    </div>, document.body)}
  </>;
}

/** Settings switch for the menu's sound effects. */
export function MenuSoundSetting() {
  const { lang } = useI18n();
  const [on, setOn] = useState(true);
  useEffect(() => {
    const sync = () => setOn(menuSoundsEnabled());
    sync(); window.addEventListener(MENU_SOUNDS_EVENT, sync);
    return () => window.removeEventListener(MENU_SOUNDS_EVENT, sync);
  }, []);
  const label = lang === 'ru' ? 'Звуки меню на главной' : 'Sunetele meniului de pe Acasă';
  return <label className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"><span>{label}</span><Switch aria-label={label} checked={on} onCheckedChange={setMenuSounds} /></label>;
}
