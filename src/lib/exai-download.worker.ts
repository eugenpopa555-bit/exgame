/// <reference lib="webworker" />
import { sha256 } from '@noble/hashes/sha2.js';
/** One resumable download into the browser's private file area. Bytes go straight from storage to disk, never through memory whole. */
type Start = { type: 'start'; owner: string; id: string; url: string; total: number; sha256: string };
type Sync = { getSize(): number; truncate(n: number): void; write(b: BufferSource, o: { at: number }): number; read(b: BufferSource, o: { at: number }): number; flush(): void; close(): void };
const scope = self as unknown as DedicatedWorkerGlobalScope;
let abort: AbortController | null = null, stopped = false;
const post = (m: Record<string, unknown>) => scope.postMessage(m);
async function run(m: Start) {
  let handle: Sync | null = null;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await (await root.getDirectoryHandle('exai-downloads', { create: true })).getDirectoryHandle(m.owner, { create: true });
    const file = await dir.getFileHandle(m.id, { create: true });
    handle = await (file as unknown as { createSyncAccessHandle(): Promise<Sync> }).createSyncAccessHandle();
    let offset = handle.getSize(); if (offset > m.total) { handle.truncate(0); offset = 0; }
    if (offset < m.total) {
      abort = new AbortController();
      const reply = await fetch(m.url, { signal: abort.signal, ...(offset ? { headers: { Range: `bytes=${offset}-` } } : {}) });
      if (reply.status === 401 || reply.status === 403) { post({ type: 'expired' }); return; }
      if (reply.status === 404) { post({ type: 'error', error: 'gone' }); return; }
      if (reply.status === 200 && offset) { handle.truncate(0); offset = 0; }
      else if (reply.status === 206) { const start = /bytes (\d+)-/.exec(reply.headers.get('content-range') ?? '')?.[1]; if (Number(start) !== offset) { handle.truncate(0); post({ type: 'error', error: 'network' }); return; } }
      else if (reply.status !== 200) { post({ type: 'error', error: 'network' }); return; }
      if (!reply.body) { post({ type: 'error', error: 'network' }); return; }
      const reader = reply.body.getReader(); let last = 0, unflushed = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        if (offset + value.length > m.total) { await reader.cancel(); handle.truncate(0); post({ type: 'error', error: 'integrity' }); return; }
        let written = 0; try { written = handle.write(value, { at: offset }); } catch { written = -1; }
        if (written !== value.length) { await reader.cancel(); handle.flush(); post({ type: 'error', error: 'space' }); return; }
        offset += written; unflushed += written; if (unflushed > 8 * 1024 * 1024) { handle.flush(); unflushed = 0; }
        const now = Date.now(); if (now - last > 250) { last = now; post({ type: 'progress', done: offset }); }
      }
      handle.flush(); post({ type: 'progress', done: offset });
      if (offset !== m.total) { post({ type: 'error', error: 'network' }); return; }
    }
    post({ type: 'verifying' });
    const hash = sha256.create(), buffer = new Uint8Array(4 * 1024 * 1024);
    for (let at = 0; at < m.total;) { if (stopped) { post({ type: 'paused', done: m.total }); return; } const n = handle.read(buffer, { at }); if (n <= 0) break; hash.update(buffer.subarray(0, n)); at += n; }
    const digest = [...hash.digest()].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (digest !== m.sha256) { handle.truncate(0); handle.flush(); post({ type: 'error', error: 'integrity' }); return; }
    post({ type: 'done' });
  } catch (e) {
    if (stopped) { try { handle?.flush(); } catch { /* closed below */ } post({ type: 'paused', done: handle ? handle.getSize() : 0 }); }
    else post({ type: 'error', error: e instanceof DOMException && e.name === 'QuotaExceededError' ? 'space' : e instanceof TypeError ? 'network' : 'storage' });
  } finally { try { handle?.close(); } catch { /* already closed */ } post({ type: 'closed' }); }
}
scope.onmessage = (e: MessageEvent<Start | { type: 'stop' }>) => { if (e.data.type === 'start') void run(e.data); else { stopped = true; abort?.abort(); } };
