import { allowAction } from './rate-limit.server';
import { accountFromRequest } from './exai-account.server';
import { AI_BUCKET } from './ex-ai';
import { DOC_FILE_MAX, DOC_MIME, DOC_STORE_DAILY, docBytesOk, docFileName, isDocKind } from './ex-doc';
import { MIDI_MIME, midiBytesOk, midiFileName } from './ex-midi';

/**
 * Keeps a document built in the EX AI app for a few minutes so the phone browser can download it:
 * the app's own page cannot save files. The account comes from the session cookie, the file must
 * really be a PDF, an Office file or a MIDI file, and the address returned works for ten minutes only.
 */
export async function storeAccountDoc(request: Request): Promise<Response> {
  const account = await accountFromRequest(request);
  if (!account) return new Response('Unauthorized', { status: 401 });
  const asked = request.headers.get('x-doc-kind');
  // A MIDI file for music programs travels the same way as a document.
  const kind = asked === 'mid' ? 'mid' as const : isDocKind(asked) ? asked : null;
  if (!kind) return new Response('Unsupported', { status: 415 });
  if (Number(request.headers.get('content-length') ?? '0') > DOC_FILE_MAX || !request.body) return new Response('Too large', { status: 413 });
  if (!(await allowAction(`exai-account-doc:${account.id}`, DOC_STORE_DAILY, 86400))) return new Response('Too many', { status: 429 });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > DOC_FILE_MAX) { void reader.cancel(); return new Response('Too large', { status: 413 }); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  if (size < 8 || !(kind === 'mid' ? midiBytesOk(bytes) : docBytesOk(bytes, kind))) return new Response('Unsupported', { status: 415 });
  let title = 'document';
  try { title = decodeURIComponent(request.headers.get('x-file-name') ?? '') || title; } catch { /* A damaged name is replaced by the default. */ }
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  // Earlier downloads of this account are no longer needed once a day has passed.
  const { data: old } = await db.storage.from(AI_BUCKET).list(account.id, { search: 'doc-', limit: 100 });
  const stale = (old ?? []).filter((file) => file.name.startsWith('doc-') && Date.parse(file.created_at ?? '') < Date.now() - 86400000).map((file) => `${account.id}/${file.name}`);
  if (stale.length) await db.storage.from(AI_BUCKET).remove(stale);
  const path = `${account.id}/doc-${crypto.randomUUID()}.${kind}`;
  const { error } = await db.storage.from(AI_BUCKET).upload(path, bytes, { contentType: kind === 'mid' ? MIDI_MIME : DOC_MIME[kind] });
  if (error) return new Response('Failed', { status: 500 });
  const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(path, 600, { download: kind === 'mid' ? midiFileName(title) : docFileName(title, kind) });
  if (!link?.signedUrl) return new Response('Failed', { status: 500 });
  return Response.json({ url: link.signedUrl }, { headers: { 'cache-control': 'no-store' } });
}
