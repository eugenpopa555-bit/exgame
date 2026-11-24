import { memo, useMemo } from 'react';
import { ArrowUpRight, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CheckerMove, DraughtsState } from '@/lib/draughts-rules';

/** Clock ticks must not rebuild the interactive board. */
export const DraughtsMatchBoard = memo(function DraughtsMatchBoard({ state, moves, selected, enabled, reversed = false, hint = null, label, onSelect }: {
  state: DraughtsState | undefined; moves: CheckerMove[]; selected: number | null; enabled: boolean;
  reversed?: boolean; hint?: CheckerMove | null; label: string; onSelect: (square: number) => void;
}) {
  const pieces = useMemo(() => new Map(state?.pieces.map(piece => [piece.y * 8 + piece.x, piece])), [state]);
  const destinations = useMemo(() => new Set(moves.filter(move => move.from === selected).map(move => move.to)), [moves, selected]);
  return <div className="draughts-board" role="group" aria-label={label}>
    {Array.from({ length: 64 }, (_, i) => {
      const row = Math.floor(i / 8), column = i % 8;
      const y = reversed ? row : 7 - row, x = reversed ? 7 - column : column, n = y * 8 + x;
      const piece = pieces.get(n);
      return <Button variant="ghost" key={n}
        className={`checker-cell ${(x + y) % 2 ? 'dark-cell' : ''} ${selected === n ? 'selected' : ''} ${enabled && destinations.has(n) ? 'target' : ''} ${hint?.from === n ? 'hint-from' : ''} ${hint?.to === n ? 'hint-to' : ''}`}
        disabled={!enabled || (x + y) % 2 === 0} aria-label={`${String.fromCharCode(97 + x)}${y + 1}${piece ? ` ${piece.side}${piece.king ? ' king' : ''}` : ''}`}
        aria-pressed={selected === n} onClick={() => onSelect(n)}>
        {piece && <span className={`checker-piece ${piece.side === 'black' ? 'black' : ''} ${state?.captured.includes(n) ? 'captured' : ''}`}>{piece.king && <Crown/>}</span>}
        {hint?.to === n && <ArrowUpRight className="draughts-hint-arrow" aria-hidden/>}
      </Button>;
    })}
  </div>;
});