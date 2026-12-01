import { memo, useMemo, useRef } from 'react';
import type React from 'react';
import { ArrowUpRight, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CheckerMove, DraughtsState } from '@/lib/draughts-rules';
import { draughtsTransition, type DraughtsTransition } from '@/lib/draughts-replay';

/** Clock ticks must not rebuild the interactive board; every single-piece change slides so both players see each move. */
export const DraughtsMatchBoard = memo(function DraughtsMatchBoard({ state, moves, selected, enabled, reversed = false, hint = null, label, onSelect }: {
  state: DraughtsState | undefined; moves: CheckerMove[]; selected: number | null; enabled: boolean;
  reversed?: boolean; hint?: CheckerMove | null; label: string; onSelect: (square: number) => void;
}) {
  const pieces = useMemo(() => new Map(state?.pieces.map(piece => [piece.y * 8 + piece.x, piece])), [state]);
  const destinations = useMemo(() => new Set(moves.filter(move => move.from === selected).map(move => move.to)), [moves, selected]);
  const seen = useRef(state), motion = useRef<{ id: number; step: DraughtsTransition | null }>({ id: 0, step: null });
  if (seen.current !== state) { motion.current = { id: motion.current.id + 1, step: draughtsTransition(seen.current, state) }; seen.current = state; }
  const { id: motionId, step } = motion.current, flip = reversed ? -1 : 1;
  const ghosts = useMemo(() => new Map(step?.removed.map(piece => [piece.y * 8 + piece.x, piece])), [step]);
  return <div className="draughts-board" role="group" aria-label={label}>
    {Array.from({ length: 64 }, (_, i) => {
      const row = Math.floor(i / 8), column = i % 8;
      const y = reversed ? row : 7 - row, x = reversed ? 7 - column : column, n = y * 8 + x;
      const piece = pieces.get(n), ghost = ghosts.get(n), moving = !!piece && step?.to === n;
      const slide = moving && step ? { '--dx': ((step.from % 8) - x) * flip, '--dy': (y - Math.floor(step.from / 8)) * flip } as React.CSSProperties : undefined;
      return <Button variant="ghost" key={n}
        className={`checker-cell ${(x + y) % 2 ? 'dark-cell' : ''} ${selected === n ? 'selected' : ''} ${enabled && destinations.has(n) ? 'target' : ''} ${hint?.from === n ? 'hint-from' : ''} ${hint?.to === n ? 'hint-to' : ''} ${step && (step.from === n || step.to === n) ? 'last-move' : ''}`}
        disabled={!enabled || (x + y) % 2 === 0} aria-label={`${String.fromCharCode(97 + x)}${y + 1}${piece ? ` ${piece.side}${piece.king ? ' king' : ''}` : ''}`}
        aria-pressed={selected === n} onClick={() => onSelect(n)}>
        {piece && <span key={moving ? `m${motionId}` : 'p'} style={slide} className={`checker-piece ${piece.side === 'black' ? 'black' : ''} ${state?.captured.includes(n) ? 'captured' : ''} ${moving ? 'moving' : ''}`}>{piece.king && <Crown/>}</span>}
        {ghost && !piece && <span key={`g${motionId}`} aria-hidden className={`checker-piece ghost ${ghost.side === 'black' ? 'black' : ''}`}>{ghost.king && <Crown/>}</span>}
        {hint?.to === n && <ArrowUpRight className="draughts-hint-arrow" aria-hidden/>}
      </Button>;
    })}
  </div>;
});