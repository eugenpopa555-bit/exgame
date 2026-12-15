import { useEffect } from 'react';
import { isPcApp } from './pc-app';

/** How much decoration this device gets: "low" keeps every screen and prize but drops glows and endless shimmers. */
export type PerfTier = 'low' | 'mid' | 'high';
const KEY = 'exg-perf-tier-v1';
const ORDER: readonly PerfTier[] = ['low', 'mid', 'high'];

/** Starting tier from what the device reports; a tier measured earlier on this device can only lower it. */
export function startingTier(info: { memory?: number | undefined; cores?: number | undefined; pc?: boolean; saved?: string | null }): PerfTier {
  const guess: PerfTier = info.pc || (info.memory !== undefined && info.memory <= 3) || (info.cores !== undefined && info.cores <= 4) ? 'low'
    : (info.memory !== undefined && info.memory <= 4) || (info.cores !== undefined && info.cores <= 6) ? 'mid' : 'high';
  const saved = ORDER.find((tier) => tier === info.saved);
  return saved && ORDER.indexOf(saved) < ORDER.indexOf(guess) ? saved : guess;
}

/** One step down after a slow stretch: the middle frame time of the sample decides, so a single hitch never counts. */
export function tierAfterFrames(tier: PerfTier, frameMs: readonly number[]): PerfTier {
  if (frameMs.length < 40 || tier === 'low') return tier;
  const sorted = [...frameMs].sort((a, b) => a - b);
  const middle = sorted[Math.floor(sorted.length / 2)] ?? 0;
  return middle > 24 ? (tier === 'high' ? 'mid' : 'low') : tier;
}

let tier: PerfTier = 'high';
let started = false;
let covers = 0;
let watching = 0;

function apply(next: PerfTier, remember: boolean) {
  tier = next;
  document.documentElement.setAttribute('data-perf', next);
  if (remember) try { localStorage.setItem(KEY, next); } catch { /* measured again next visit */ }
}

/** The tier this device is on right now; games read it when they create their picture. */
export function perfTier(): PerfTier { return tier; }

/** Called once in the browser: picks the tier before the entry screens draw. */
export function startPerfEngine(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
  const nav = navigator as Navigator & { deviceMemory?: number };
  apply(startingTier({ memory: nav.deviceMemory, cores: navigator.hardwareConcurrency, pc: isPcApp(), saved }), false);
}

/** While an entry screen is up, real frame times are sampled; a slow device is stepped down and remembered. */
function watchFrames() {
  if (watching || tier === 'low') return;
  const frames: number[] = [];
  let last = 0, skipped = 0;
  const tick = (now: number) => {
    if (!covers || document.hidden) { watching = 0; return; }
    if (last) { if (skipped < 20) skipped += 1; else frames.push(now - last); }
    last = now;
    if (frames.length >= 90) {
      const next = tierAfterFrames(tier, frames);
      if (next !== tier) apply(next, true);
      frames.length = 0;
      if (tier === 'low') { watching = 0; return; }
    }
    watching = requestAnimationFrame(tick);
  };
  watching = requestAnimationFrame(tick);
}

/** A full-screen entry screen is showing: the app underneath stops drawing and animating until it closes. */
export function useEntryCover(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    covers += 1;
    document.documentElement.setAttribute('data-entry-cover', '');
    watchFrames();
    return () => { covers -= 1; if (covers <= 0) { covers = 0; document.documentElement.removeAttribute('data-entry-cover'); } };
  }, [open]);
}

const decoded = new Set<string>();
/** Downloads and decodes pictures ahead of the screen that shows them, so nothing pops in or stalls an animation. */
export function preloadImages(urls: readonly string[]): void {
  if (typeof Image === 'undefined') return;
  for (const url of urls) {
    if (decoded.has(url)) continue;
    decoded.add(url);
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    void image.decode?.().catch(() => { decoded.delete(url); });
  }
}
export function usePreloadImages(when: boolean, urls: readonly string[]): void {
  useEffect(() => { if (when) preloadImages(urls); }, [when]);
}
