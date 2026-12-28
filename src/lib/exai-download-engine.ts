import { DEFAULT_SETTINGS, needsUpdate, networkAllows, nextToStart, restoredState, speedOf, taskFrom, type DownloadPackage, type DownloadSettings, type DownloadTask, type Sample } from './exai-downloads';
/** Device-side download manager. Browser: private file area (OPFS) through a worker. Android app 3.0+: native private files through the app's bound port. */
type DriverEvent = { type: 'progress' | 'paused'; done: number } | { type: 'verifying' | 'done' | 'expired' | 'closed' } | { type: 'error'; error: NonNullable<DownloadTask['error']> };
type Driver = { native: boolean; start(t: DownloadTask, url: string, emit: (e: DriverEvent) => void): void; stop(id: string): void; remove(owner: string, id: string): Promise<void>; space(): Promise<{ free: number | null; used: number | null }> };
export type Ticket = (id: string) => Promise<{ url: string; bytes: number; sha256: string; version: string } | null>;
type NativeReply = { dl?: boolean; free?: number; used?: number; state?: string; done?: number; error?: string; llm?: boolean };
export function nativeSend(command: Record<string, unknown>): Promise<NativeReply> | null {
  const send = typeof window === 'undefined' ? undefined : (window as unknown as { __exaiOfflineSend?: (c: Record<string, unknown>) => Promise<NativeReply> }).__exaiOfflineSend;
  return send ? send(command) : null;
}
import { dropTask, loadTasks, removeLocalFile, saveTask } from './exai-download-db';
export { loadTasks };

function webDriver(): Driver {
  const workers = new Map<string, { worker: Worker; closed: Promise<void> }>();
  return {
    native: false,
    start(t, url, emit) {
      const worker = new Worker(new URL('./exai-download.worker.ts', import.meta.url), { type: 'module' }); let close = () => {};
      const closed = new Promise<void>((r) => { close = r; });
      worker.onmessage = (e: MessageEvent<DriverEvent>) => { if (e.data.type === 'closed') { worker.terminate(); workers.delete(t.id); close(); } emit(e.data); };
      worker.onerror = () => { worker.terminate(); workers.delete(t.id); close(); emit({ type: 'error', error: 'storage' }); emit({ type: 'closed' }); };
      workers.set(t.id, { worker, closed });
      worker.postMessage({ type: 'start', owner: t.owner, id: t.id, url, total: t.bytes, sha256: t.sha256 });
    },
    stop(id) { workers.get(id)?.worker.postMessage({ type: 'stop' }); },
    async remove(owner, id) {
      const w = workers.get(id); if (w) { w.worker.postMessage({ type: 'stop' }); await w.closed; }
      await removeLocalFile(owner, id);
    },
    async space() { try { const e = await navigator.storage.estimate(); return { free: e.quota !== undefined && e.usage !== undefined ? Math.max(0, e.quota - e.usage) : null, used: e.usage ?? null }; } catch { return { free: null, used: null }; } },
  };
}
function nativeDriver(): Driver {
  const polls = new Map<string, ReturnType<typeof setInterval>>();
  const end = (id: string) => { const p = polls.get(id); if (p) clearInterval(p); polls.delete(id); };
  return {
    native: true,
    start(t, url, emit) {
      const fail = () => { end(t.id); emit({ type: 'error', error: 'storage' }); emit({ type: 'closed' }); };
      void nativeSend({ op: 'dl-start', id: t.id, url, total: t.bytes, sha256: t.sha256, meta: JSON.stringify(t) })?.then(() => {
        let verifying = false;
        polls.set(t.id, setInterval(() => { void nativeSend({ op: 'dl-status', id: t.id })?.then((s) => {
          if (!polls.has(t.id)) return;
          if (s.state === 'downloading') emit({ type: 'progress', done: s.done ?? 0 });
          else if (s.state === 'verifying') { if (!verifying) { verifying = true; emit({ type: 'progress', done: t.bytes }); emit({ type: 'verifying' }); } }
          else { end(t.id);
            if (s.state === 'done') emit({ type: 'done' }); else if (s.state === 'paused') emit({ type: 'paused', done: s.done ?? 0 }); else if (s.state === 'expired') emit({ type: 'expired' });
            else emit({ type: 'error', error: s.error === 'integrity' || s.error === 'space' || s.error === 'gone' || s.error === 'network' ? s.error : 'storage' });
            emit({ type: 'closed' }); }
        }, fail); }, 600));
      }, fail);
    },
    stop(id) { void nativeSend({ op: 'dl-stop', id }); },
    async remove(_owner, id) { end(id); await nativeSend({ op: 'dl-delete', id }); },
    async space() { try { const r = await nativeSend({ op: 'dl-info' }); return { free: r?.free ?? null, used: r?.used ?? null }; } catch { return { free: null, used: null }; } },
  };
}
const SETTINGS = 'exai-download-settings';
export function readSettings(): DownloadSettings {
  try { const v = JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Partial<DownloadSettings>; return { wifiOnly: v.wifiOnly === true, parallel: [1, 2, 3].includes(v.parallel ?? 0) ? v.parallel as number : DEFAULT_SETTINGS.parallel }; } catch { return DEFAULT_SETTINGS; }
}
export function connectionType(): string | undefined { return (navigator as unknown as { connection?: { type?: string } }).connection?.type; }

class Engine {
  owner = ''; settings: DownloadSettings = DEFAULT_SETTINGS; native = false; supported = true;
  private tasks = new Map<string, DownloadTask>(); private list: DownloadTask[] = []; private listeners = new Set<() => void>();
  private samples = new Map<string, Sample[]>(); private running = new Set<string>(); private intent = new Map<string, 'user' | 'network'>(); private tries = new Map<string, number>();
  private saved = new Map<string, number>(); private notBefore = new Map<string, number>(); private driver: Driver | null = null; private ticket: Ticket | null = null; private timer: ReturnType<typeof setTimeout> | null = null; private wired = false;
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.list;
  speed(id: string) { return speedOf(this.samples.get(id) ?? []); }
  private emit() { this.list = [...this.tasks.values()].sort((a, b) => b.updated - a.updated); for (const fn of this.listeners) fn(); }
  private set(t: DownloadTask, patch: Partial<DownloadTask>, persist = true) {
    const next = { ...t, ...patch, updated: persist ? Date.now() : t.updated }; if (!('error' in patch) && patch.state && patch.state !== 'failed') delete next.error;
    this.tasks.set(t.id, next); this.emit(); if (persist) void saveTask(next).catch(() => {}); return next;
  }
  async init(owner: string, ticket: Ticket) {
    this.ticket = ticket; if (this.owner === owner && this.driver) return; this.owner = owner; this.settings = readSettings();
    let native = false; try { native = (await nativeSend({ op: 'dl-info' }))?.dl === true; } catch { native = false; }
    this.native = native; this.driver = native ? nativeDriver() : webDriver();
    this.supported = native || (typeof Worker !== 'undefined' && !!navigator.storage && 'getDirectory' in navigator.storage);
    this.tasks.clear(); for (const t of await loadTasks(owner).catch(() => [])) this.tasks.set(t.id, { ...t, state: restoredState(t.state) }); this.emit();
    if (!this.wired) { this.wired = true; const again = () => this.pump(); window.addEventListener('online', again); window.addEventListener('offline', again); (navigator as unknown as { connection?: EventTarget }).connection?.addEventListener?.('change', again); }
    try { void navigator.storage?.persist?.(); } catch { /* optional */ }
    this.pump();
  }
  lock() { for (const id of this.running) { this.intent.set(id, 'network'); this.driver?.stop(id); } this.owner = ''; this.driver = null; this.tasks.clear(); this.emit(); }
  setSettings(s: DownloadSettings) { this.settings = s; try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* private mode */ } this.emit(); this.pump(); }
  space() { return this.driver?.space() ?? Promise.resolve({ free: null, used: null }); }
  enqueue(p: DownloadPackage | Omit<DownloadPackage, 'key'>) {
    if (!this.owner || !this.supported) return; const old = this.tasks.get(p.id); if (old && old.state !== 'failed' && !needsUpdate(old, { ...p, key: '' })) return;
    const t = taskFrom(this.owner, { ...p, key: '' }, Date.now()); this.tries.delete(p.id); this.tasks.set(t.id, t); this.emit(); void saveTask(t).catch(() => {}); this.pump();
  }
  /** A newer version replaces the installed file: the old bytes are removed first, then the new ones are fetched and verified. */
  async update(p: Omit<DownloadPackage, 'key'>) { await this.remove(p.id); this.enqueue(p); }
  pause(id: string) { const t = this.tasks.get(id); if (!t) return; if (this.running.has(id)) { this.intent.set(id, 'user'); this.driver?.stop(id); } else if (t.state === 'queued' || t.state === 'waiting') this.set(t, { state: 'paused' }); }
  resume(id: string) { const t = this.tasks.get(id); if (t && (t.state === 'paused' || t.state === 'failed')) { this.tries.delete(id); this.notBefore.delete(id); this.set(t, { state: 'queued' }); this.pump(); } }
  async remove(id: string) {
    const t = this.tasks.get(id); if (!t || !this.driver) return; this.intent.set(id, 'user');
    await this.driver.remove(t.owner, id); this.running.delete(id); this.tasks.delete(id); this.samples.delete(id); this.intent.delete(id); this.emit(); await dropTask(t.owner, id).catch(() => {}); this.pump();
  }
  async clear() { for (const t of [...this.tasks.values()]) await this.remove(t.id); }
  private later(ms: number) { if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; this.pump(); }, ms); }
  pump() {
    if (!this.driver || !this.owner || !this.supported) return;
    const allowed = networkAllows(this.settings, navigator.onLine, connectionType());
    if (!allowed) { for (const id of this.running) { const t = this.tasks.get(id); if (t?.state === 'downloading') { this.intent.set(id, 'network'); this.driver.stop(id); } } for (const t of this.tasks.values()) if (t.state === 'queued') this.set(t, { state: 'waiting' }, false); return; }
    const free = Math.min(3, Math.max(1, this.settings.parallel)) - this.running.size; if (free <= 0) return;
    const now = Date.now(), ready = [...this.tasks.values()].filter((x) => !this.running.has(x.id) && (this.notBefore.get(x.id) ?? 0) <= now);
    const held = [...this.notBefore.values()].filter((at) => at > now); if (held.length) this.later(Math.min(...held) - now + 20);
    for (const t of nextToStart(ready, free)) void this.begin(t);
  }
  private async begin(t: DownloadTask) {
    const driver = this.driver, ticket = this.ticket; if (!driver || !ticket || this.running.has(t.id)) return; this.running.add(t.id); this.intent.delete(t.id);
    let cur = this.set(t, { state: 'downloading' });
    let link: Awaited<ReturnType<Ticket>> = null, reachable = true; try { link = await ticket(t.id); } catch { reachable = false; }
    cur = this.tasks.get(t.id) ?? cur;
    if (!this.tasks.has(t.id) || this.intent.get(t.id) === 'user') { this.running.delete(t.id); if (this.tasks.has(t.id)) this.set(cur, { state: 'paused' }); this.pump(); return; }
    if (!link) { this.running.delete(t.id); if (reachable) this.set(cur, { state: 'failed', error: 'gone' }); else this.retry(cur); return; }
    if (link.bytes !== cur.bytes || link.sha256 !== cur.sha256) { await driver.remove(cur.owner, cur.id); cur = this.set(cur, { bytes: link.bytes, sha256: link.sha256, version: link.version, done: 0 }); }
    driver.start(cur, link.url, (e) => {
      const now = this.tasks.get(t.id); if (!now) return;
      if (e.type === 'progress') { const s = this.samples.get(t.id) ?? []; s.push({ at: Date.now(), done: e.done }); while (s.length > 2 && (s[s.length - 1]?.at ?? 0) - (s[0]?.at ?? 0) > 5000) s.shift(); this.samples.set(t.id, s);
        const due = Date.now() - (this.saved.get(t.id) ?? 0) > 2000; if (due) this.saved.set(t.id, Date.now()); this.tries.delete(t.id); this.set(now, { done: e.done, state: 'downloading' }, due); }
      else if (e.type === 'verifying') this.set(now, { state: 'verifying', done: now.bytes });
      else if (e.type === 'done') this.set(now, { state: 'installed', done: now.bytes });
      else if (e.type === 'paused') this.set(now, { state: this.intent.get(t.id) === 'network' ? 'waiting' : 'paused', done: Math.min(e.done, now.bytes) });
      else if (e.type === 'expired') this.set(now, { state: 'queued' });
      else if (e.type === 'error') { if (e.error === 'network') this.retry(now); else this.set(now, { state: 'failed', error: e.error, ...(e.error === 'integrity' ? { done: 0 } : {}) }); }
      else { this.running.delete(t.id); this.samples.delete(t.id); this.later(50); }
    });
  }
  /** Interrupted transfers keep their bytes and try again by themselves a few times before asking the person. */
  private retry(t: DownloadTask) { const n = (this.tries.get(t.id) ?? 0) + 1; this.tries.set(t.id, n); if (n > 4) { this.set(t, { state: 'failed', error: 'network' }); return; } this.notBefore.set(t.id, Date.now() + Math.min(30000, 2000 * 2 ** n)); this.set(t, { state: 'waiting' }); }
}
export const downloads = new Engine();
