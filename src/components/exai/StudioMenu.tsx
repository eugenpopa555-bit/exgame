import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { X } from 'lucide-react';
import { STUDIO, STUDIO_IDS, studioPick, type StudioId } from '@/lib/ex-ai-studio';
import { arcGeometry, centerIndex, isTap, releaseTarget, slotLook, slotOffset } from '@/lib/radial-menu';
import general from '@/assets/exai-studio/general.webp.asset.json';
import school from '@/assets/exai-studio/school.webp.asset.json';
import sport from '@/assets/exai-studio/sport.webp.asset.json';
import computer from '@/assets/exai-studio/computer.webp.asset.json';
import music from '@/assets/exai-studio/music.webp.asset.json';
import gaming from '@/assets/exai-studio/gaming.webp.asset.json';
import developer from '@/assets/exai-studio/developer.webp.asset.json';
import creative from '@/assets/exai-studio/creative.webp.asset.json';
import type { Words } from './GuestAi';

export const STUDIO_ART: Record<StudioId, string> = { calendar: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><rect x="5" y="5" width="66" height="66" rx="22" fill="white" stroke="#dae1ed"/><rect x="20" y="23" width="36" height="34" rx="6" fill="none" stroke="#7450db" stroke-width="3"/><path d="M20 34h36M29 19v9M47 19v9M30 42h5M42 42h5M30 49h5" stroke="#7450db" stroke-width="3"/></svg>')}`, general: general.url, school: school.url, sport: sport.url, computer: computer.url, music: music.url, gaming: gaming.url, developer: developer.url, creative: creative.url, video: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><rect x="5" y="5" width="66" height="66" rx="22" fill="white" stroke="#dae1ed"/><rect x="19" y="25" width="27" height="26" rx="6" fill="none" stroke="#2f75ed" stroke-width="3"/><path d="m46 33 12-7v24l-12-7" fill="none" stroke="#2f75ed" stroke-width="3" stroke-linejoin="round"/></svg>')}` };
const COUNT = STUDIO_IDS.length;
const ICON = 76;

/**
 * The glass semicircle of specialist assistants. It only reports the chosen assistant; the chat
 * keeps the choice. Geometry and gesture rules are the ones of the Home menu in EX GAMING.
 */
export function StudioMenu({ active, lang, T, onPick, onClose }: { active: StudioId; lang: 'ro' | 'ru' | 'en'; T: Words; onPick: (id: StudioId) => void; onClose: () => void }) {
  const start = Math.max(0, STUDIO_IDS.indexOf(active));
  const [center, setCenter] = useState(start);
  const stage = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const pos = useRef(start);
  const frame = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; pos: number; lastY: number; lastT: number; speed: number; moved: boolean } | null>(null);
  const moved = useRef(false);

  const draw = useCallback(() => {
    const el = stage.current; if (!el) return;
    const g = arcGeometry(el.clientWidth, el.clientHeight);
    for (const node of paths.current) node?.setAttribute('d', g.path);
    STUDIO_IDS.forEach((_, i) => {
      const node = items.current[i]; if (!node) return;
      const o = slotOffset(i, pos.current, COUNT), look = slotLook(o), at = g.point(o * g.step);
      node.style.transform = `translate3d(${at.x - ICON / 2}px, ${at.y - ICON / 2}px, 0) scale(${look.scale})`;
      node.style.opacity = String(look.opacity);
      node.style.zIndex = String(10 - Math.round(Math.abs(o) * 2));
      node.style.pointerEvents = look.opacity > 0.4 ? 'auto' : 'none';
      node.tabIndex = look.opacity > 0.4 ? 0 : -1;
      node.dataset['center'] = String(Math.abs(o) < 0.35);
    });
    setCenter(centerIndex(pos.current, COUNT));
  }, []);

  const glide = useCallback((to: number) => {
    cancelAnimationFrame(frame.current);
    const from = pos.current, began = performance.now();
    const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.min(520, 220 + Math.abs(to - from) * 90);
    const step = (now: number) => {
      const t = ms ? Math.min(1, (now - began) / ms) : 1;
      pos.current = from + (to - from) * (1 - Math.pow(1 - t, 3));
      draw();
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [draw]);

  useEffect(() => {
    draw();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowDown') glide(Math.round(pos.current) + 1);
      else if (event.key === 'ArrowUp') glide(Math.round(pos.current) - 1);
    };
    window.addEventListener('resize', draw);
    window.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(frame.current); window.removeEventListener('resize', draw); window.removeEventListener('keydown', key); };
  }, [draw, glide, onClose]);

  /** Arc length between two neighbouring icons, so the ring follows the finger one to one. */
  const slotPx = () => { const el = stage.current; if (!el) return 200; const g = arcGeometry(el.clientWidth, el.clientHeight); return Math.max(60, g.radius * g.step); };
  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    cancelAnimationFrame(frame.current);
    moved.current = false;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, pos: pos.current, lastY: event.clientY, lastT: performance.now(), speed: 0, moved: false };
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    if (!d.moved && isTap(event.clientX - d.x, event.clientY - d.y)) return;
    d.moved = true; moved.current = true;
    const px = slotPx(), now = performance.now(), dt = Math.max(1, now - d.lastT);
    d.speed = (-(event.clientY - d.lastY) / px) / (dt / 1000);
    d.lastY = event.clientY; d.lastT = now;
    pos.current = d.pos - (event.clientY - d.y) / px;
    draw();
  };
  const up = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (d.moved) glide(releaseTarget(pos.current, performance.now() - d.lastT > 120 ? 0 : d.speed));
  };
  const tap = (index: number) => {
    if (moved.current) { moved.current = false; return; }
    const offset = slotOffset(index, pos.current, COUNT);
    const id = STUDIO_IDS[index];
    if (Math.abs(offset) < 0.35 && id) onPick(id);
    else glide(Math.round(pos.current + offset));
  };

  const shown = STUDIO_IDS[center] ?? 'general';
  return <div className="exai-studio" role="dialog" aria-modal="true" aria-label={T('Asistenți EX AI', 'Помощники EX AI', 'EX AI assistants')}>
    <div ref={stage} className="exai-studio-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; glide(Math.round(pos.current)); }}
      onClick={(event) => { if (moved.current) { moved.current = false; return; } if (event.target === event.currentTarget) onClose(); }}>
      <svg className="exai-studio-arc" aria-hidden="true">
        <path ref={(node) => { paths.current[0] = node; }} className="exai-studio-arc-body" />
        <path ref={(node) => { paths.current[1] = node; }} className="exai-studio-arc-edge" />
        <path ref={(node) => { paths.current[2] = node; }} className="exai-studio-arc-light" />
      </svg>
      {STUDIO_IDS.map((id, index) => <button key={id} type="button" ref={(node) => { items.current[index] = node; }} className="exai-studio-item" aria-label={STUDIO[id].name} aria-current={id === active} onClick={() => tap(index)}>
        <img src={STUDIO_ART[id]} alt="" width={ICON} height={ICON} draggable={false} />
      </button>)}
      <div className="exai-studio-label" key={shown} aria-live="polite">
        <strong>{STUDIO[shown].name}</strong>
        <small>{studioPick(STUDIO[shown].hint, lang)}</small>
        <button type="button" onClick={() => onPick(shown)}>{shown === active ? T('Ales', 'Выбрано', 'Selected') : T('Alege', 'Выбрать', 'Choose')}</button>
      </div>
      <button type="button" className="exai-round exai-studio-close" aria-label={T('Închide', 'Закрыть', 'Close')} onClick={onClose}><X /></button>
    </div>
  </div>;
}
