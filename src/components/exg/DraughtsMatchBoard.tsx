import { memo, useMemo, useRef } from 'react';
import type React from 'react';
import { ArrowUpRight, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CheckerMove, DraughtsState } from '@/lib/draughts-rules';
import { draughtsTransition, type DraughtsTransition } from '@/lib/draughts-replay';
import { swipeTarget, useDraughtsControl } from '@/lib/draughts-control';

type Drag = { pointer: number; from: number; x: number; y: number; cell: number; piece: HTMLElement | null; moved: boolean };
const settle = (piece: HTMLElement | null) => { if (!piece) return; for (const name of ['transform', 'z-index', 'transition', 'animation']) piece.style.removeProperty(name); };

/** Clock ticks must not rebuild the interactive board; every single-piece change slides so both players see each move. */
export const DraughtsMatchBoard = memo(function DraughtsMatchBoard({ state, moves, selected, enabled, reversed = false, hint = null, label, onSelect, onMove }: {
  state: DraughtsState | undefined; moves: CheckerMove[]; selected: number | null; enabled: boolean;
  reversed?: boolean; hint?: CheckerMove | null; label: string; onSelect: (square: number) => void;
  /** Plays a legal move directly; with it, swipe control lets the player drag a piece towards its square. */
  onMove?: (move: CheckerMove) => void;
}) {
  const control = useDraughtsControl();
  const pieces = useMemo(() => new Map(state?.pieces.map(piece => [piece.y * 8 + piece.x, piece])), [state]);
  const destinations = useMemo(() => new Set(moves.filter(move => move.from === selected).map(move => move.to)), [moves, selected]);
  const sources = useMemo(() => new Set(moves.map(move => move.from)), [moves]);
  const seen = useRef(state), motion = useRef<{ id: number; step: DraughtsTransition | null; slide: boolean }>({ id: 0, step: null, slide: true });
  const drag = useRef<Drag | null>(null), handled = useRef(false), dropped = useRef<number | null>(null);
  if (seen.current !== state) {
    const next = draughtsTransition(seen.current, state);
    // A piece the player dragged is already under the finger: it does not slide in again.
    motion.current = { id: motion.current.id + 1, step: next, slide: !next || dropped.current !== next.to };
    dropped.current = null; seen.current = state;
  }
  const { id: motionId, step, slide: slides } = motion.current, flip = reversed ? -1 : 1;
  const ghosts = useMemo(() => new Map(step?.removed.map(piece => [piece.y * 8 + piece.x, piece])), [step]);
  const down = (event: React.PointerEvent<HTMLDivElement>) => {
    handled.current = false;
    if (control !== 'swipe' || !enabled || !onMove || !event.isPrimary || event.button > 0 || drag.current) return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-square]'), from = Number(cell?.dataset['square']);
    if (!cell || !sources.has(from)) return;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { return; }
    drag.current = { pointer: event.pointerId, from, x: event.clientX, y: event.clientY, cell: cell.getBoundingClientRect().width || 1, piece: cell.querySelector<HTMLElement>('.checker-piece'), moved: false };
    handled.current = true;
    if (selected !== from) onSelect(from);
  };
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = event.clientX - d.x, dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    if (d.piece) { d.piece.style.transition = 'none'; d.piece.style.animation = 'none'; d.piece.style.zIndex = '6'; d.piece.style.transform = `translate(${dx}px,${dy}px) scale(1.14)`; }
  };
  const up = (event: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    setTimeout(() => { handled.current = false; }, 80);
    const target = cancelled || !d.moved ? null : swipeTarget(moves, d.from, (event.clientX - d.x) / d.cell * flip, (d.y - event.clientY) / d.cell * flip);
    settle(d.piece);
    if (target && onMove) { dropped.current = target.to; onMove(target); }
  };
  return <div className={`draughts-board ${control === 'swipe' && onMove ? 'swipe-control' : ''}`} role="group" aria-label={label}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={event => up(event, true)}>
    {Array.from({ length: 64 }, (_, i) => {
      const row = Math.floor(i / 8), column = i % 8;
      const y = reversed ? row : 7 - row, x = reversed ? 7 - column : column, n = y * 8 + x;
      const piece = pieces.get(n), ghost = ghosts.get(n), moving = !!piece && step?.to === n && slides;
      const slide = moving && step ? { '--dx': ((step.from % 8) - x) * flip, '--dy': (y - Math.floor(step.from / 8)) * flip } as React.CSSProperties : undefined;
      return <Button variant="ghost" key={n} data-square={n}
        className={`checker-cell ${(x + y) % 2 ? 'dark-cell' : ''} ${selected === n ? 'selected' : ''} ${enabled && destinations.has(n) ? 'target' : ''} ${enabled && sources.has(n) ? 'movable' : ''} ${hint?.from === n ? 'hint-from' : ''} ${hint?.to === n ? 'hint-to' : ''} ${step && (step.from === n || step.to === n) ? 'last-move' : ''}`}
        disabled={!enabled || (x + y) % 2 === 0} aria-label={`${String.fromCharCode(97 + x)}${y + 1}${piece ? ` ${piece.side}${piece.king ? ' king' : ''}` : ''}`}
        aria-pressed={selected === n} onClick={() => { if (handled.current) { handled.current = false; return; } onSelect(n); }}>
        {piece && <span key={moving ? `m${motionId}` : 'p'} style={slide} className={`checker-piece ${piece.side === 'black' ? 'black' : ''} ${state?.captured.includes(n) ? 'captured' : ''} ${moving ? 'moving' : ''}`}>{piece.king && <Crown/>}</span>}
        {ghost && !piece && <span key={`g${motionId}`} aria-hidden className={`checker-piece ghost ${ghost.side === 'black' ? 'black' : ''}`}>{ghost.king && <Crown/>}</span>}
        {hint?.to === n && <ArrowUpRight className="draughts-hint-arrow" aria-hidden/>}
      </Button>;
    })}
  </div>;
});
