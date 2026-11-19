import type { RacePhase } from './rules';

export function finishCinematic(phase: RacePhase, prize: number, versus: boolean, winner: string | null, userId: string) {
  if (phase !== 'won' && phase !== 'lost') return null;
  if (versus && !winner && phase === 'won') return null;
  return (versus ? winner === userId : phase === 'won' && prize >= 100) ? 'victory' : 'disappointed';
}