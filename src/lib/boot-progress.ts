/** Estimated preparation progress: completion is gated by restored application state. */
export function bootProgress(elapsedMs: number, ready: boolean) {
  return ready ? 100 : Math.min(94, Math.max(1, Math.round(1 + 93 * (1 - Math.exp(-Math.max(0, elapsedMs) / 2200)))));
}