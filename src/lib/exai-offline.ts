/** Local device-only library. No server reads, AI calls or credentials are stored here. */
export const OFFLINE_CATEGORIES = ['answers', 'conversations', 'recipes', 'images', 'translations', 'documents', 'tutorials', 'code', 'videos', 'audio'] as const;
export type OfflineCategory = typeof OFFLINE_CATEGORIES[number];
export type OfflineMedia = { name: string; mime: string; data: string };
export type OfflineEntry = { id: string; owner: string; title: string; category: OfflineCategory; favorite: boolean; updated: number; body: string; media: OfflineMedia[]; automatic: boolean };
export type OfflineCommand = { op: 'bind' | 'lock' | 'list' | 'get' | 'put' | 'delete' | 'clear' | 'prefs' | 'open' | 'share' | 'copy' | 'view'; owner?: string; id?: string; entry?: OfflineEntry; auto?: boolean; text?: string; file?: OfflineMedia };
export type OfflineReply = { owner?: string; items?: OfflineEntry[]; entry?: OfflineEntry; auto?: boolean; ok?: boolean };
declare global { interface Window { __exaiOfflineSend?: (command: OfflineCommand) => Promise<OfflineReply> } }
const DB = 'exai-offline-v1';
const MAX_FILE = 24 * 1024 * 1024;
const MAX_ENTRY = 48 * 1024 * 1024;
export async function offlineOwner(email: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function offlineMatches(entry: OfflineEntry, owner: string, search = '', category = '', favorite = false) {
  return entry.owner === owner && (!category || category === entry.category) && (!favorite || entry.favorite) && `${entry.title}\n${entry.body}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
}
export function validOfflineEntry(entry: OfflineEntry, owner: string) {
  return /^[a-f0-9]{64}$/.test(owner) && entry.owner === owner && /^[a-zA-Z0-9_-]{1,100}$/.test(entry.id) && entry.title.length > 0 && entry.title.length <= 120 && entry.body.length <= 300_000 && OFFLINE_CATEGORIES.includes(entry.category) && entry.media.length <= 30 && entry.media.every((m) => /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|mp4|wav|ogg|midi|flac)|application\/(octet-stream|json)|application\/pdf|text\/(plain|csv|markdown)|application\/vnd\.[a-zA-Z0-9.+-]+|application\/msword)$/.test(m.mime) && /^[A-Za-z0-9+/=]*$/.test(m.data) && m.data.length <= Math.ceil(MAX_FILE * 4 / 3)) && JSON.stringify(entry).length <= MAX_ENTRY;
}
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('entries', { keyPath: ['owner', 'id'] }); req.result.createObjectStore('meta'); };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
}
async function transaction<T>(store: 'entries' | 'meta', mode: IDBTransactionMode, run: (s: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode); let value: T;
    run(tx.objectStore(store), (v) => { value = v; });
    tx.oncomplete = () => { db.close(); resolve(value); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Local storage failed')); };
  });
}
async function meta(key: string): Promise<unknown> { return transaction('meta', 'readonly', (s, done) => { const r = s.get(key); r.onsuccess = () => done(r.result); }); }
async function setMeta(key: string, value: unknown) { await transaction('meta', 'readwrite', (s, done) => { s.put(value, key); done(true); }); }
/** Browser adapter; Android uses its origin-bound message port and private SQLite instead. */
export async function localOffline(command: OfflineCommand): Promise<OfflineReply> {
  if (command.op === 'bind') {
    if (!command.owner || !/^[a-f0-9]{64}$/.test(command.owner)) throw new Error('Invalid owner');
    await setMeta('active', command.owner); return { owner: command.owner, ok: true };
  }
  if (command.op === 'copy') { await navigator.clipboard.writeText(command.text ?? ''); return { ok: true }; }
  if (command.op === 'lock') { await setMeta('active', null); return { ok: true }; }
  const active = await meta('active');
  if (typeof active !== 'string' || !active || (command.owner && command.owner !== active)) throw new Error('Sign in to open your local library');
  if (command.op === 'prefs') { if (command.auto !== undefined) await setMeta(`auto:${active}`, command.auto); return { owner: active, auto: (await meta(`auto:${active}`)) === true }; }
  if (command.op === 'put') {
    if (command.entry?.automatic && (await meta(`auto:${active}`)) !== true) throw new Error('Autosave is off');
    if (!command.entry || !validOfflineEntry(command.entry, active)) throw new Error('Invalid or oversized local content');
    await transaction('entries', 'readwrite', (s, done) => { s.put(command.entry); done(true); }); return { ok: true };
  }
  if (command.op === 'get') { const entry = await transaction<OfflineEntry | undefined>('entries', 'readonly', (s, done) => { const r = s.get([active, command.id ?? '']); r.onsuccess = () => done(r.result); }); return entry ? { owner: active, entry } : { owner: active }; }
  if (command.op === 'delete') { await transaction('entries', 'readwrite', (s, done) => { s.delete([active, command.id ?? '']); done(true); }); return { ok: true }; }
  if (command.op === 'clear') {
    await transaction('entries', 'readwrite', (s, done) => { const r = s.openCursor(IDBKeyRange.bound([active, ''], [active, '\uffff'])); r.onsuccess = () => { if (r.result) { r.result.delete(); r.result.continue(); } else done(true); }; });
    await setMeta(`auto:${active}`, false); return { ok: true };
  }
  const items = await transaction<OfflineEntry[]>('entries', 'readonly', (s, done) => {
    const list: OfflineEntry[] = []; const r = s.openCursor(IDBKeyRange.bound([active, ''], [active, '\uffff']));
    r.onsuccess = () => { if (r.result) { const e = r.result.value as OfflineEntry; list.push({ ...e, media: [] }); r.result.continue(); } else done(list); };
  });
  return { owner: active, items: items.sort((a, b) => b.updated - a.updated) };
}
export async function offline(command: OfflineCommand): Promise<OfflineReply> {
  if (navigator.userAgent.includes('EXAIApp') && !window.__exaiOfflineSend) throw new Error('Native offline storage not ready');
  return window.__exaiOfflineSend ? window.__exaiOfflineSend(command) : localOffline(command);
}
export async function mediaBytes(blob: Blob, name: string): Promise<OfflineMedia> {
  if (blob.size > MAX_FILE) throw new Error('File exceeds 24 MB');
  const data = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] ?? ''); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
  return { name, mime: blob.type || 'text/plain', data };
}
export async function openOfflineLibrary() {
  if (window.__exaiOfflineSend) await offline({ op: 'open' });
  else window.location.assign('/exai-offline/index.html');
}
export async function saveOfflineAnswer(owner: string, id: string, title: string, body: string, media: OfflineMedia[], category: OfflineCategory, automatic = false) {
  const old = (await offline({ op: 'get', owner, id })).entry;
  const entry: OfflineEntry = { id, owner, title: old?.title ?? (title.trim().slice(0, 120) || 'EX AI'), category: old?.category ?? category, body, media, favorite: old?.favorite ?? false, updated: Date.now(), automatic };
  await offline({ op: 'put', owner, entry });
  // Request persistence only on a saving gesture; Safari may still reclaim browser data.
  if (!window.__exaiOfflineSend && !automatic) void navigator.storage?.persist?.().catch(() => false);
}
