import type { DownloadTask } from './exai-downloads';
/** Device-only record of downloads, per account. Shared by the app page and the standalone offline reader; no network. */
const DB = 'exai-downloads-v1';
function db(): Promise<IDBDatabase> { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('tasks', { keyPath: ['owner', 'id'] }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
  const d = await db(); return new Promise((res, rej) => { const t = d.transaction('tasks', mode); let v: T; run(t.objectStore('tasks'), (x) => { v = x; }); t.oncomplete = () => { d.close(); res(v); }; t.onerror = t.onabort = () => { d.close(); rej(t.error ?? new Error('Local storage failed')); }; });
}
export const loadTasks = (owner: string) => tx<DownloadTask[]>('readonly', (s, done) => { const r = s.getAll(IDBKeyRange.bound([owner, ''], [owner, '\uffff'])); r.onsuccess = () => done(r.result as DownloadTask[]); });
export const saveTask = (t: DownloadTask) => tx<boolean>('readwrite', (s, done) => { s.put(t); done(true); });
export const dropTask = (owner: string, id: string) => tx<boolean>('readwrite', (s, done) => { s.delete([owner, id]); done(true); });

export async function removeLocalFile(owner: string, id: string) {
  try { const root = await navigator.storage.getDirectory(); const dir = await (await root.getDirectoryHandle('exai-downloads')).getDirectoryHandle(owner); await dir.removeEntry(id); } catch { /* nothing stored */ }
}
