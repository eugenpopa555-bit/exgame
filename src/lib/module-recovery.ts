const KEY = 'exg-module-recovery';
const WINDOW_MS = 60_000;
let installed = false;

export function installModuleRecovery() {
  if (typeof window === 'undefined' || installed) return;
  installed = true;
  window.addEventListener('unhandledrejection', event => { recoverModuleLoad(event.reason); });
  window.addEventListener('error', event => { recoverModuleLoad(event.error ?? event.message); });
}

export function isModuleLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Loading chunk [\w-]+ failed|Unable to preload CSS/i.test(message);
}

/** A fresh document replaces stale chunk URLs; never reload repeatedly offline. */
export function recoverModuleLoad(error: unknown): boolean {
  if (!isModuleLoadError(error) || typeof window === 'undefined' || !navigator.onLine) return false;
  try {
    const now = Date.now();
    const previous = Number(sessionStorage.getItem(KEY) ?? 0);
    if (previous > 0 && now - previous < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    // Without storage we cannot safely prevent a reload loop.
    return false;
  }
}