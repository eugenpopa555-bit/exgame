import { AI_BUCKET, ownsPath } from './ex-ai';
import { mediaCategory } from './exai-media';
/** Register a verified private upload. Idempotent, never resurrects deleted files. */
export async function indexMedia(accountId: string, path: string, name: string, mime: string, size: number, chatId: string | null = null, messageId: string | null = null) {
  if (!ownsPath(accountId, path)) throw new Error('Invalid media ownership');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { error } = await db.from('exai_media_files').upsert({ account_id: accountId, path, name: name.slice(0, 120), mime, size_bytes: size, category: mediaCategory(mime), chat_id: chatId, message_id: messageId }, { onConflict: 'path', ignoreDuplicates: true });
  if (error) throw new Error('Media catalog unavailable');
}
/** Delete only the authenticated account's selected catalog files; chat text is untouched. */
export async function removeMedia(accountId: string, ids: string[]) {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: rows, error } = await db.from('exai_media_files').select('id,path').eq('account_id', accountId).in('id', ids).is('deleted_at', null);
  if (error || !rows || rows.length !== new Set(ids).size || rows.some((r) => !ownsPath(accountId, r.path))) return false;
  const { error: marked } = await db.from('exai_media_files').update({ deleted_at: new Date().toISOString() }).eq('account_id', accountId).in('id', ids).is('deleted_at', null);
  if (marked) return false;
  const { error: removed } = await db.storage.from(AI_BUCKET).remove(rows.map((r) => r.path));
  if (removed) { await db.from('exai_media_files').update({ deleted_at: null }).eq('account_id', accountId).in('id', ids); return false; }
  return true;
}
