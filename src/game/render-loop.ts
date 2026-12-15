/** Rendering only: no work in background tabs, no catch-up simulation after a hidden interval. */
export function startVisibleFrames(frame: (time: number) => void, resetClock: () => void): () => void {
  let pending: number | null = null;
  let stopped = false;
  const schedule = () => {
    if (!stopped && !document.hidden && pending === null) pending = requestAnimationFrame(tick);
  };
  const tick = (time: number) => {
    pending = null;
    if (stopped || document.hidden) return;
    schedule();
    frame(time);
  };
  const visibility = () => {
    if (pending !== null) cancelAnimationFrame(pending);
    pending = null;
    resetClock();
    schedule();
  };
  document.addEventListener('visibilitychange', visibility);
  schedule();
  return () => {
    stopped = true;
    if (pending !== null) cancelAnimationFrame(pending);
    pending = null;
    document.removeEventListener('visibilitychange', visibility);
  };
}

/** Do not invalidate layout or replace DOM text when its value is unchanged. */
export function writeHudText(element: HTMLElement | null, text: string): void {
  if (element && element.textContent !== text) element.textContent = text;
}
export function writeHudProgress(element: HTMLElement | null, axis: 'width' | 'height', percent: number): void {
  const value = `${Number(Math.max(0, Math.min(100, percent)).toFixed(2))}%`;
  if (element && element.style[axis] !== value) element.style[axis] = value;
}
