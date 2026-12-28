import { offline, mediaBytes, saveOfflineAnswer, type OfflineEntry } from './exai-offline';
import type { MediaFile } from './exai-media';
export function localMediaFile(entry: OfflineEntry): MediaFile | null {
  if (!entry.id.startsWith('media-')) return null;
  try { const file: MediaFile = JSON.parse(entry.body); return file.id && entry.id === `media-${file.id}` && typeof file.name === 'string' && typeof file.mime === 'string' ? file : null; } catch { return null; }
}
export async function localMediaList(owner: string) {
  if (!owner) return [];
  const reply = await offline({ op: 'list', owner }); return (reply.items ?? []).flatMap((e) => { const file = localMediaFile(e); return file ? [file] : []; });
}
export async function readLocalMedia(owner: string, id: string): Promise<Blob | null> {
  const e = (await offline({ op: 'get', owner, id: `media-${id}` })).entry; const m = e?.media[0];
  if (!m) return null; return new Blob([Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0))], { type: m.mime });
}
/** Download original bytes, show real streaming progress, and only announce saved after storage commits. */
export async function saveLocalMedia(owner: string, file: MediaFile, url: string, progress: (bytes: number, total: number) => void) {
  const reply = await fetch(url); if (!reply.ok || !reply.body) throw new Error('Download failed');
  const total = Number(reply.headers.get('content-length')) || file.size_bytes; const reader = reply.body.getReader(); let size = 0; const parts: Uint8Array[] = [];
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 24 * 1024 * 1024) { await reader.cancel(); throw new Error('File exceeds 24 MB offline limit'); } parts.push(value); progress(size, total); }
  if (total && size !== total) throw new Error('Incomplete download');
  const blob = new Blob(parts as BlobPart[], { type: file.mime });
  await saveOfflineAnswer(owner, `media-${file.id}`, file.name, JSON.stringify(file), [await mediaBytes(blob, file.name)], file.category === 'images' ? 'images' : file.category === 'videos' ? 'videos' : file.category === 'audio' ? 'audio' : 'documents');
}
