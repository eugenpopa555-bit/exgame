/** EX AI downloads centre: pure rules shared by the page, the engine, the server catalogue and tests. */
export const DOWNLOAD_KINDS = ['map', 'route', 'model', 'photo', 'video', 'document', 'audio', 'other'] as const;
export type DownloadKind = typeof DOWNLOAD_KINDS[number];
export type DownloadState = 'queued' | 'waiting' | 'downloading' | 'paused' | 'verifying' | 'installed' | 'failed';
export type Tri = { ro: string; ru: string; en: string };
/** One real object in the owner's storage, described by the owner's catalogue and confirmed by the bucket listing. */
export type DownloadPackage = { id: string; kind: DownloadKind; title: Tri; key: string; bytes: number; sha256: string; version: string; region?: string; family?: string; ram_mb?: number; license?: string; license_url?: string; attribution?: string };
export type DownloadTask = { owner: string; id: string; kind: DownloadKind; title: Tri; bytes: number; done: number; sha256: string; version: string; state: DownloadState; error?: 'network' | 'integrity' | 'space' | 'storage' | 'gone'; updated: number; region?: string; family?: string; ram_mb?: number; license?: string };
export type DownloadSettings = { wifiOnly: boolean; parallel: number };
export const DEFAULT_SETTINGS: DownloadSettings = { wifiOnly: false, parallel: 2 };
export const CATALOG_KEY = 'catalog/downloads.json';
export const MAX_PACKAGE_BYTES = 16 * 1024 * 1024 * 1024;

function text(v: unknown, max: number) { return typeof v === 'string' && v.trim().length > 0 && v.length <= max ? v.trim() : null; }
function tri(v: unknown): Tri | null {
  const one = text(v, 80); if (one) return { ro: one, ru: one, en: one };
  if (!v || typeof v !== 'object') return null; const o = v as Record<string, unknown>;
  const en = text(o['en'], 80) ?? text(o['ro'], 80); if (!en) return null;
  return { ro: text(o['ro'], 80) ?? en, ru: text(o['ru'], 80) ?? en, en };
}
/** Accept only complete, lawful-to-list entries. A model must be GGUF and name its licence; nothing is invented for missing fields. */
export function parsePackage(raw: unknown): DownloadPackage | null {
  if (!raw || typeof raw !== 'object') return null; const o = raw as Record<string, unknown>;
  const id = text(o['id'], 64), key = text(o['key'], 300), sha = text(o['sha256'], 64)?.toLowerCase(), version = text(o['version'], 24), title = tri(o['title']);
  const kind = DOWNLOAD_KINDS.find((k) => k === o['kind']); const bytes = o['bytes'];
  if (!id || !/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id) || !key || !sha || !version || !title || !kind) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key) || key.includes('..') || key.includes('//') || key.startsWith('catalog/')) return null;
  if (!/^[a-f0-9]{64}$/.test(sha) || typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes <= 0 || bytes > MAX_PACKAGE_BYTES) return null;
  const pkg: DownloadPackage = { id, kind, title, key, bytes, sha256: sha, version };
  const region = text(o['region'], 60), family = text(o['family'], 40), license = text(o['license'], 80), attribution = text(o['attribution'], 160), url = text(o['license_url'], 300);
  if (region) pkg.region = region; if (family) pkg.family = family; if (license) pkg.license = license; if (attribution) pkg.attribution = attribution;
  if (url && /^https:\/\/[^\s]+$/.test(url)) pkg.license_url = url;
  const ram = o['ram_mb']; if (typeof ram === 'number' && Number.isInteger(ram) && ram > 0 && ram <= 262144) pkg.ram_mb = ram;
  if (kind === 'model' && (!key.toLowerCase().endsWith('.gguf') || !pkg.license || !pkg.ram_mb)) return null;
  return pkg;
}
/** The catalogue lists a package only when the bucket really holds that object with exactly that size. */
export function parseCatalog(raw: unknown, objects: Map<string, number>): DownloadPackage[] {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { packages?: unknown }).packages) ? (raw as { packages: unknown[] }).packages : [];
  const seen = new Set<string>(); const out: DownloadPackage[] = [];
  for (const item of list.slice(0, 500)) { const p = parsePackage(item); if (!p || seen.has(p.id) || objects.get(p.key) !== p.bytes) continue; seen.add(p.id); out.push(p); }
  return out;
}
export function taskFrom(owner: string, p: DownloadPackage, now: number): DownloadTask {
  const t: DownloadTask = { owner, id: p.id, kind: p.kind, title: p.title, bytes: p.bytes, done: 0, sha256: p.sha256, version: p.version, state: 'queued', updated: now };
  if (p.region) t.region = p.region; if (p.family) t.family = p.family; if (p.ram_mb) t.ram_mb = p.ram_mb; if (p.license) t.license = p.license;
  return t;
}
export function needsUpdate(task: DownloadTask | undefined, p: DownloadPackage) { return !!task && task.state === 'installed' && (task.version !== p.version || task.sha256 !== p.sha256); }
/** Unknown network type (Safari, desktop) cannot be refused: the page says so instead of pretending to check. */
export function networkAllows(settings: DownloadSettings, online: boolean, type: string | undefined) {
  if (!online) return false; if (!settings.wifiOnly) return true;
  return type === undefined || type === 'wifi' || type === 'ethernet';
}
export function networkTypeKnown(type: string | undefined) { return type !== undefined && type !== 'unknown' && type !== 'none' && type !== 'other'; }
/** Oldest queued first, never above the person's simultaneous limit. */
export function nextToStart(tasks: DownloadTask[], parallel: number): DownloadTask[] {
  const limit = Math.min(3, Math.max(1, Math.floor(parallel) || 1));
  const active = tasks.filter((t) => t.state === 'downloading' || t.state === 'verifying').length;
  return tasks.filter((t) => t.state === 'queued' || t.state === 'waiting').sort((a, b) => a.updated - b.updated || a.id.localeCompare(b.id)).slice(0, Math.max(0, limit - active));
}
/** A task left active by a closed page resumes from the bytes already on the device. */
export function restoredState(state: DownloadState): DownloadState { return state === 'downloading' || state === 'verifying' ? 'queued' : state; }
export type Sample = { at: number; done: number };
/** Bytes per second over the recent window; 0 until two readings exist. */
export function speedOf(samples: Sample[]): number {
  const first = samples[0], last = samples[samples.length - 1];
  if (!first || !last || last.at <= first.at || last.done <= first.done) return 0;
  return (last.done - first.done) / ((last.at - first.at) / 1000);
}
export function etaSeconds(bytes: number, done: number, speed: number): number | null { return speed > 0 && bytes > done ? Math.ceil((bytes - done) / speed) : null; }
export function percent(bytes: number, done: number) { return bytes > 0 ? Math.min(100, Math.floor(done / bytes * 100)) : 0; }
export function sizeText(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`; if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`; if (n >= 1024) return `${Math.round(n / 1024)} KB`; return `${n} B`;
}
export function durationText(s: number) { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60; return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`; }
export type StorageShare = { maps: number; models: number; files: number };
export function storageShare(items: { kind: DownloadKind; bytes: number }[]): StorageShare {
  const s = { maps: 0, models: 0, files: 0 };
  for (const i of items) { if (i.kind === 'map' || i.kind === 'route') s.maps += i.bytes; else if (i.kind === 'model') s.models += i.bytes; else s.files += i.bytes; }
  return s;
}
/** deviceMemory is a rounded hint capped at 8 GB and missing on iPhone; unknown stays unknown. */
export function modelFit(ramMb: number | undefined, deviceGb: number | undefined): 'ok' | 'low' | 'unknown' {
  if (!ramMb || !deviceGb) return 'unknown'; if (deviceGb * 1024 >= ramMb) return 'ok'; return deviceGb >= 8 ? 'unknown' : 'low';
}
export function mediaKind(category: string): DownloadKind { return category === 'images' ? 'photo' : category === 'videos' ? 'video' : category === 'audio' ? 'audio' : category === 'pdf' || category === 'documents' ? 'document' : 'other'; }
