import { allowAction } from './rate-limit.server';
import { accountFromRequest } from './exai-account.server';
import { AI_BUCKET } from './ex-ai';
import { aiDocs, DOC_FILE_MAX, DOC_MIME, docBytesOk, docFileName, isDocKind } from './ex-doc';
import { MIDI_MIME, midiBytesOk, midiFileName } from './ex-midi';
import { accountDocPath } from './exai-doc-id';
import { mediaFolder } from './exai-media';

/** Preserve originals privately; idempotent history reads do not spend the explicit-download budget. */
export async function storeAccountDoc(request: Request): Promise<Response> {
  const account = await accountFromRequest(request);
  if (!account) return new Response('Unauthorized', { status: 401 });
  const asked = request.headers.get('x-doc-kind');
  const kind = asked === 'mid' ? 'mid' as const : isDocKind(asked) ? asked : null;
  if (!kind) return new Response('Unsupported', { status: 415 });
  if (Number(request.headers.get('content-length') ?? '0') > DOC_FILE_MAX || !request.body) return new Response('Too large', { status: 413 });
  let title = 'document'; try { title = decodeURIComponent(request.headers.get('x-file-name') ?? '') || title; } catch { /* safe default */ }
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  let messageId: string | null = null, chatId: string | null = null;
  const mime = kind === 'mid' ? MIDI_MIME : DOC_MIME[kind];
  let path = mediaFolder(account.id, mime, `doc-${crypto.randomUUID()}.${kind}`);
  const askedId = request.headers.get('x-message-id');
  if (askedId) {
    if (!/^[a-f0-9-]{36}$/i.test(askedId)) return new Response('Bad request', { status: 400 });
    const { data: message } = await db.from('exai_messages').select('id,chat_id,body').eq('id', askedId).eq('role', 'assistant').maybeSingle();
    const { data: chat } = message ? await db.from('exai_chats').select('id').eq('id', message.chat_id).eq('account_id', account.id).maybeSingle() : { data: null };
    if (!message || !chat) return new Response('Not found', { status: 404 });
    const index = Number(request.headers.get('x-doc-index'));
    const doc = Number.isInteger(index) && index >= 0 ? aiDocs(message.body)[index] : null;
    if (!doc || doc.kind !== kind) return new Response('Unsupported', { status: 415 });
    path = await accountDocPath(account.id, message.id, doc); title = doc.title; messageId = message.id; chatId = chat.id;
    const { data: existing, error } = await db.from('exai_media_files').select('path,deleted_at').eq('account_id', account.id).eq('path', path).maybeSingle();
    if (error) return new Response('Failed', { status: 503 });
    if (existing?.deleted_at) return Response.json({ deleted: true }, { headers: { 'cache-control': 'no-store' } });
    if (existing) {
      const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(path, 600, { download: docFileName(title, doc.kind) });
      return link?.signedUrl ? Response.json({ url: link.signedUrl, path }, { headers: { 'cache-control': 'no-store' } }) : new Response('Failed', { status: 500 });
    }
  }
  // Background preservation cannot block the explicit download/MIDI endpoint's separate budget.
  const key = messageId ? `exai-account-doc-preserve:${account.id}` : `exai-account-doc:${account.id}`;
  if (!(await allowAction(key, messageId ? 300 : 60, 3600))) return new Response('Too many', { status: 429 });
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > DOC_FILE_MAX) { void reader.cancel(); return new Response('Too large', { status: 413 }); } chunks.push(value); }
  const bytes = new Uint8Array(size); let at = 0; for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  if (size < 8 || !(kind === 'mid' ? midiBytesOk(bytes) : docBytesOk(bytes, kind))) return new Response('Unsupported', { status: 415 });
  const name = kind === 'mid' ? midiFileName(title) : docFileName(title, kind);
  const { error } = await db.storage.from(AI_BUCKET).upload(path, bytes, { contentType: mime });
  if (error) {
    const { data: duplicate } = await db.from('exai_media_files').select('id').eq('account_id', account.id).eq('path', path).is('deleted_at', null).maybeSingle();
    if (!duplicate) return new Response('Failed', { status: 500 });
  }
  try { const { indexMedia } = await import('./exai-media.server'); await indexMedia(account.id, path, name, mime, size, chatId, messageId); } catch { return new Response('Failed', { status: 500 }); }
  const { data: link } = await db.storage.from(AI_BUCKET).createSignedUrl(path, 600, { download: name });
  return link?.signedUrl ? Response.json({ url: link.signedUrl, path }, { headers: { 'cache-control': 'no-store' } }) : new Response('Failed', { status: 500 });
}
