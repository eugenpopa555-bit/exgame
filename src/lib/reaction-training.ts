/** Daily reaction training shown after the entry reel and the cube; no prize depends on it. */
export const REACTION_ROUNDS = 10;
/** How long one coin stays on screen before it counts as missed. */
export const REACTION_COIN_MS = 1400;

export type ReactionVerdict = 'lightning' | 'good' | 'slow';
export type ReactionStatus = { done: boolean };

export function asReactionStatus(value: unknown): ReactionStatus | null {
  if (!value || typeof value !== 'object') return null;
  const done = (value as Record<string, unknown>)['done'];
  return typeof done === 'boolean' ? { done } : null;
}

/** Mean reaction of the caught coins only, in whole milliseconds; 0 when none was caught. */
export function averageReaction(times: readonly number[]): number {
  if (times.length === 0) return 0;
  return Math.round(times.reduce((sum, ms) => sum + ms, 0) / times.length);
}

/** Good or not: almost every coin caught fast is "lightning", most coins at a fair speed is "good". */
export function reactionVerdict(hits: number, averageMs: number): ReactionVerdict {
  if (hits >= 9 && averageMs <= 450) return 'lightning';
  if (hits >= 7 && averageMs <= 650) return 'good';
  return 'slow';
}

export const reactionSeconds = (ms: number) => (ms / 1000).toFixed(2).replace('.', ',');
