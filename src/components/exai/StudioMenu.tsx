import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { X } from 'lucide-react';
import { TOOL_IDS, toolName, toolHint, type ToolId } from '@/lib/exai-tool-intent';
import { centerIndex, isTap, releaseTarget, slotLook, slotOffset } from '@/lib/radial-menu';
import { ToolMark } from './ToolMark';
import type { Words } from './GuestAi';

function geometry(w: number, h: number) {
  const radius = Math.min(w * .36, h * .29, 160), cx = w - 34, cy = h / 2, step = .95;
  return { radius, step, point: (angle: number) => ({ x: cx - radius * Math.cos(angle), y: cy + radius * Math.sin(angle) }) };
}
const COUNT = TOOL_IDS.length;
const ICON = 76;

/**
 * The glass semicircle of specialist assistants. It only reports the chosen assistant; the chat
 * keeps the choice. Geometry and gesture rules are the ones of the Home menu in EX GAMING.
 */
export function StudioMenu({ active, lang, T, onPick, onClose }: { active: ToolId; lang: 'ro' | 'ru' | 'en'; T: Words; onPick: (id: ToolId) => void; onClose: () => void }) {
  const start = Math.max(0, TOOL_IDS.indexOf(active));
  const [center, setCenter] = useState(start);
  const stage = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const pos = useRef(start);
  const frame = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; pos: number; lastY: number; lastT: number; speed: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const [visible, setVisible] = useState(true);
  const [shine, setShine] = useState(true);

  const draw = useCallback(() => {
    const el = stage.current; if (!el) return;
    const g = geometry(el.clientWidth, el.clientHeight);
    el.style.setProperty('--studio-radius', `${g.radius}px`);
    TOOL_IDS.forEach((_, i) => {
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
    const visibility = () => { setVisible(!document.hidden); if (document.hidden) { cancelAnimationFrame(frame.current); pos.current = Math.round(pos.current); drag.current = null; draw(); } };
    document.addEventListener('visibilitychange', visibility);
    visibility();
    const observer = new ResizeObserver(draw); if (stage.current) observer.observe(stage.current);
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowDown') glide(Math.round(pos.current) + 1);
      else if (event.key === 'ArrowUp') glide(Math.round(pos.current) - 1);
    };
    window.addEventListener('resize', draw);
    window.addEventListener('keydown', key);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); cancelAnimationFrame(frame.current); window.removeEventListener('resize', draw); window.removeEventListener('keydown', key); };
  }, [draw, glide, onClose]);

  /** Arc length between two neighbouring icons, so the ring follows the finger one to one. */
  const slotPx = () => { const el = stage.current; if (!el) return 200; const g = geometry(el.clientWidth, el.clientHeight); return Math.max(60, g.radius * g.step); };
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
    const id = TOOL_IDS[index];
    if (Math.abs(offset) < 0.35 && id) onPick(id);
    else glide(Math.round(pos.current + offset));
  };

  const shown = TOOL_IDS[center] ?? 'general';
  return <div className="exai-studio" data-motion={visible && shine} role="dialog" aria-modal="true" aria-label={T('Asistenți EX AI', 'Помощники EX AI', 'EX AI assistants')}>
    <div ref={stage} className="exai-studio-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; glide(Math.round(pos.current)); }}
      onClick={(event) => { if (moved.current) { moved.current = false; return; } if (event.target === event.currentTarget) onClose(); }}>
      <div className="exai-studio-glass" aria-hidden="true" />
      {TOOL_IDS.map((id, index) => <button key={id} type="button" ref={(node) => { items.current[index] = node; }} className="exai-studio-item" aria-label={toolName(id, lang)} aria-current={id === active} onClick={() => tap(index)}>
        <ToolMark id={id} />
      </button>)}
      <div className="exai-studio-label" key={shown} aria-live="polite">
        <strong>{toolName(shown, lang)}</strong>
        <small>{toolHint(shown, lang)}</small>
        <button type="button" onClick={() => onPick(shown)}>{shown === active ? T('Ales', 'Выбрано', 'Selected') : T('Alege', 'Выбрать', 'Choose')}</button>
      </div>
      <div className="exai-studio-controls">
        <button type="button" aria-label={T('Funcția anterioară', 'Предыдущая функция', 'Previous tool')} onClick={() => glide(Math.round(pos.current) - 1)}>↑</button>
        <button type="button" aria-label={T('Funcția următoare', 'Следующая функция', 'Next tool')} onClick={() => glide(Math.round(pos.current) + 1)}>↓</button>
        <button type="button" aria-pressed={shine} onClick={() => setShine(!shine)}>{T('Reflexii', 'Блики', 'Reflections')}</button>
      </div>
      <button type="button" className="exai-round exai-studio-close" aria-label={T('Închide', 'Закрыть', 'Close')} onClick={onClose}><X /></button>
    </div>
  </div>;
}
