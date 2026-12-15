/**
 * Owner-only autopilot for EX DRAGON SWING. It never changes the rules: it looks ahead by
 * running copies of the same simulation and only answers "finger down or up", so the server
 * replay of its inputs is an ordinary attempt.
 */
import { createSwing, stepSwing, type SwingEvent, type SwingState } from './sim';

/** Steps one decision covers, how many decisions it looks ahead and how many futures it keeps. */
const STEP = 4, DEPTH = 40, WIDTH = 40;
/** A plan must finish well inside the 30-minute attempt limit. */
export const AUTOPILOT_MAX_TICKS = 45_000;
export const AUTOPILOT_VARIANTS = 8;

function cloneSwing(s: SwingState): SwingState {
  return { ...s, items: s.items.map((it) => ({ ...it })) };
}

type Node = { s: SwingState; first: boolean; value: number };

function value(s: SwingState, heart: number): number {
  if (s.won) return 1e12;
  // Hearts first, then distance; diamonds charge the fury flight, which is the safest travel.
  return s.lives * heart + (s.dead ? -1e9 : 0) + s.far + s.x * 0.5 + s.vx * 12 + s.bonus * 20 + s.charge * 30 + s.y * 0.2;
}

function decide(state: SwingState, effort: number, heart: number, width: number): boolean {
  const depth = DEPTH * (effort > 1 ? 2 : 1), keep = width * effort;
  let beam: Node[] = [];
  for (let d = 0; d < depth; d++) {
    const next: Node[] = [];
    for (const n of d === 0 ? [null] : beam) {
      if (n && (n.s.dead || n.s.won)) { next.push(n); continue; }
      for (const hold of [true, false]) {
        const s = cloneSwing(n ? n.s : state);
        for (let i = 0; i < STEP; i++) stepSwing(s, hold);
        next.push({ s, first: n ? n.first : hold, value: value(s, heart) });
      }
    }
    next.sort((a, b) => b.value - a.value);
    // Keep different futures, not many copies of the fastest one: one per place, speed and rope state.
    const seen = new Set<string>(); beam = [];
    for (const n of next) {
      const k = `${n.s.lives}:${Math.floor(n.s.x / 40)}:${Math.floor(n.s.y / 40)}:${Math.floor(n.s.vy / 4)}:${n.s.hook}`;
      if (seen.has(k)) continue;
      seen.add(k); beam.push(n);
      if (beam.length >= keep) break;
    }
  }
  return beam[0] ? beam[0].first : false;
}

/** One pilot per attempt: call it before every step with the live state; it answers finger down or up. */
export function createAutopilot(variant = 0): (s: SwingState) => boolean {
  const width = WIDTH + 8 * variant, phase = variant % STEP;
  let hold = false, bestFar = 0, stalled = 0;
  return (s) => {
    if (s.far > bestFar + 1) { bestFar = s.far; stalled = 0; } else stalled += 1;
    if (s.tick % STEP === phase || s.tick === 0) {
      // Hanging without speed in front of a mine cannot be solved by waiting: spend the spare heart to get through.
      const heart = stalled > 420 && s.lives > 1 ? 300 : 1e7;
      hold = decide(s, stalled > 240 ? 4 : stalled > 90 ? 2 : 1, heart, width);
    }
    return hold;
  };
}

export type AutopilotPlan = { events: SwingEvent[]; ticks: number; won: boolean };

/**
 * Plans a whole attempt ahead in small slices so the page stays responsive. `work(budgetMs)`
 * returns the finished plan, or null while more slices are needed.
 */
export function planSwingAttempt(seed: number, rulesVersion: number, variant = 0): { work: (budgetMs: number) => AutopilotPlan | null; progress: () => number } {
  const s = createSwing(seed, rulesVersion), pilot = createAutopilot(variant), events: SwingEvent[] = [];
  let hold = false, bestFar = 0, stuckAt = 0;
  return {
    progress: () => s.score,
    work: (budgetMs) => {
      const until = Date.now() + budgetMs;
      while (!s.dead && !s.won && s.tick < AUTOPILOT_MAX_TICKS) {
        const h = pilot(s);
        if (h !== hold) { hold = h; events.push([s.tick + 1, h ? 1 : 0]); }
        stepSwing(s, hold);
        if (s.far > bestFar + 1) { bestFar = s.far; stuckAt = s.tick; }
        // No spare heart and no way forward: this plan is lost, so another variant is tried at once.
        else if (s.lives <= 1 && s.tick - stuckAt > 700) break;
        if ((s.tick & 7) === 0 && Date.now() >= until) return null;
      }
      return { events, ticks: s.tick, won: s.won };
    },
  };
}
