import type * as THREE from 'three';
import { perfTier, type PerfTier } from '@/lib/perf-engine';

/** High-DPI phones do not need a 3x game canvas; the CSS layout stays exactly the same. */
export const GAME_DPR_CAP = 1.5;

/**
 * Picture settings by device tier: weak phones and the computer build draw fewer pixels without edge smoothing.
 * Only the drawing changes; rules, scores and prizes never read this.
 */
export function gameRenderProfile(tier: PerfTier = perfTier()): { antialias: boolean; maxRatio: number; canvasRatio: number } {
  if (tier === 'low') return { antialias: false, maxRatio: 1, canvasRatio: 1 };
  if (tier === 'mid') return { antialias: true, maxRatio: 1.25, canvasRatio: 1.5 };
  return { antialias: true, maxRatio: GAME_DPR_CAP, canvasRatio: 2 };
}
const SLOW_MS = 25;
const FAST_MS = 19;
const SLOW_FRAMES = 40;
const FAST_FRAMES = 240;
const STEP = 0.25;

type RatioRenderer = Pick<THREE.WebGLRenderer, 'setPixelRatio'>;

/**
 * Lowers only rendering resolution after sustained slow frames. Game simulation and input
 * timing are independent, so a weak GPU cannot change a score or make controls run faster.
 */
export function createAdaptiveRenderRatio(renderer: RatioRenderer, deviceRatio = window.devicePixelRatio || 1, cap = GAME_DPR_CAP) {
  const maximum = Math.max(1, Math.min(cap, deviceRatio));
  const minimum = Math.min(1, maximum);
  let ratio = maximum;
  let last: number | null = null;
  let slow = 0;
  let fast = 0;
  renderer.setPixelRatio(ratio);

  const apply = (next: number) => {
    ratio = Math.max(minimum, Math.min(maximum, next));
    renderer.setPixelRatio(ratio);
  };

  return {
    frame(time: number) {
      const elapsed = last === null ? 0 : time - last;
      last = time;
      // Ignore the first frame, tab switches and one-off loading stalls.
      if (!elapsed || elapsed > 250) { slow = 0; fast = 0; return; }
      if (elapsed > SLOW_MS) { slow += 1; fast = 0; }
      else if (elapsed < FAST_MS) { fast += 1; slow = 0; }
      else { slow = 0; fast = 0; }
      if (slow >= SLOW_FRAMES && ratio > minimum) {
        apply(ratio - STEP);
        slow = 0;
      } else if (fast >= FAST_FRAMES && ratio < maximum) {
        apply(ratio + STEP);
        fast = 0;
      }
    },
    ratio() { return ratio; },
  };
}
