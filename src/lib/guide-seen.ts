/**
 * One place that remembers an acknowledged guide on this installation.
 * Pressing "Am înțeles" always saves; uninstalling clears it with the rest of the device data.
 */
const acknowledged = new Set<string>();

export function guideDone(key: string, doneValue = 'done'): boolean {
  if (acknowledged.has(key)) return true;
  try { return localStorage.getItem(key) === doneValue; } catch { return false; }
}

export function markGuideDone(key: string, doneValue = 'done'): void {
  acknowledged.add(key);
  try { localStorage.setItem(key, doneValue); } catch { /* Remembered for this visit only. */ }
}

/** Test helper: forget the in-memory acknowledgements. */
export function resetGuideMemory(): void { acknowledged.clear(); }
