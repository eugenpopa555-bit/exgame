import { accountFromRequest } from './exai-account.server';
import { allowAction } from './rate-limit.server';
import { AI_BUCKET } from './ex-ai';
import { mediaFolder } from './exai-media';
import { indexMedia } from './exai-media.server';
import { mediaUploadKind } from './exai-media-upload';
export async function uploadMedia(request: Request) {
  const account = await accountFromRequest(request); if (!account) return new Response('Unauthorized', { status: 401 });
  if (!(await allowAction(`exai-media-upload:${account.id}`, 60, 3600))) return new Response('Too many', { status: 429 });
  const max = 24 * 1024 * 1024; if (!request.body || Number(request.headers.get('content-length')) > max) return new Response('Too large', { status: 413 });
  const reader = request.body.getReader(); let size = 0; const parts: Uint8Array[] = [];
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > max) { await reader.cancel(); return new Response('Too large', { status: 413 }); } parts.push(value); }
  if (!size) return new Response('Empty', { status: 400 });
  const bytes = new Uint8Array(size); let at = 0; for (const part of parts) { bytes.set(part, at); at += part.length; }
  let name = 'EX AI'; try { name = decodeURIComponent(request.headers.get('x-file-name') ?? '').replace(/[\u0000-\u001f/\\]/g, '').trim().slice(0, 120) || name; } catch { /* retain safe default */ }
  const kind = mediaUploadKind(bytes, name); const path = mediaFolder(account.id, kind.mime, `${crypto.randomUUID()}.${kind.ext}`);
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { error } = await db.storage.from(AI_BUCKET).upload(path, bytes, { contentType: kind.mime }); if (error) return new Response('Failed', { status: 500 });
  try { await indexMedia(account.id, path, name, kind.mime, size); } catch { await db.storage.from(AI_BUCKET).remove([path]); return new Response('Failed', { status: 500 }); }
  return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
}
