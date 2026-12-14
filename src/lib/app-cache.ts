import type { QueryClient } from '@tanstack/react-query';
import { Capacitor, registerPlugin } from '@capacitor/core';

type AppCachePlugin = { size(): Promise<{ bytes: number }>; clear(): Promise<{ freed: number }> };
const AppCache = registerPlugin<AppCachePlugin>('AppCache');
const native = () => { try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AppCache'); } catch { return false; } };

const KEY = 'exg-cache-clean-day';
/** The cleaning page is offered at the first entry of each day on this device. */
export function cacheCleanDue(lastDay: string | null, today: string): boolean { return lastDay !== today; }
export function readCacheCleanDay(): string | null { try { return localStorage.getItem(KEY); } catch { return null; } }
export function saveCacheCleanDay(day: string): void { try { localStorage.setItem(KEY, day); } catch { /* offered again next entry */ } }

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${Math.max(0, Math.round(bytes / 1024))} KB`;
}

/** Temporary files only; null when the device does not say. Sign-in and saved settings are never counted or removed. */
export async function cacheSize(): Promise<number | null> {
  try {
    if (native()) return (await AppCache.size()).bytes;
    const estimate = await navigator.storage?.estimate?.() as (StorageEstimate & { usageDetails?: { caches?: number } }) | undefined;
    return estimate?.usageDetails?.caches ?? null;
  } catch { return null; }
}

/** Removes temporary files and unused loaded data. The account, language and saved settings stay. Returns freed bytes when known. */
export async function clearAppCache(client: QueryClient): Promise<number | null> {
  const before = await cacheSize();
  let freed: number | null = null;
  try {
    if (typeof caches !== 'undefined') { const names = await caches.keys(); await Promise.all(names.map((name) => caches.delete(name))); }
  } catch { /* nothing stored there */ }
  try { if (native()) freed = (await AppCache.clear()).freed; } catch { /* older installed app without the cleaner */ }
  // Data of screens that are not open is dropped; it is read again when the screen is opened.
  for (const query of client.getQueryCache().findAll()) if (query.getObserversCount() === 0) client.getQueryCache().remove(query);
  if (freed !== null) return freed;
  const after = await cacheSize();
  return before !== null && after !== null ? Math.max(0, before - after) : null;
}
