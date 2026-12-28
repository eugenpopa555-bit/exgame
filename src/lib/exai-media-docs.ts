import { aiDocs } from './ex-doc';
/** Build and preserve each completed document, sequentially. Server deduplicates by message and source. */
export async function preserveDocuments(id: string, body: string, signal?: AbortSignal) {
  const docs = aiDocs(body);
  if (!docs.length) return;
  const { buildDoc } = await import('./ex-doc-build');
  for (const [index, doc] of docs.entries()) {
    if (signal?.aborted) return;
    const blob = await buildDoc(doc);
    const reply = await fetch('/api/ex-ai-account-doc', { method: 'POST', credentials: 'same-origin', ...(signal ? { signal } : {}), headers: { 'content-type': blob.type, 'x-doc-kind': doc.kind, 'x-file-name': encodeURIComponent(doc.title), 'x-message-id': id, 'x-doc-index': String(index) }, body: blob });
    if (!reply.ok) throw new Error('Document could not be preserved');
  }
}
