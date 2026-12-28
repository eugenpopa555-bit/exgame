/**
 * Temporary generated pictures of EX AI accounts. A new generated picture is catalogued with a
 * 24-hour term; "Save" clears the term on the same file (no copy); an hourly server job removes
 * expired files from storage. No AI call is made anywhere here. Pictures without a term (every
 * picture made before this feature, and every saved one) are never touched.
 */
import { AI_BUCKET, ownsPath } from './ex-ai';
import { IMAGE_TTL_MS, type ImageState } from './exai-image-expiry';

const db = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;

/** Catalogues a picture just generated for this account as temporary. */
export async function registerTemporaryImage(owner: string, path: string, size: number, now = Date.now()): Promise<boolean> {
  if (!ownsPath(owner, path)) return false;
  const { error } = await (await db()).from('exai_media_files').insert({ account_id: owner, path, name: 'ex-ai.jpg', mime: 'image/jpeg', size_bytes: size, category: 'images', expires_at: new Date(now + IMAGE_TTL_MS).toISOString() });
  if (error) console.error('EX AI temporary picture not catalogued');
  return !error;
}

/** The term of the account's own pictures; a picture with no catalogue row or no term is permanent. */
export async function imageStates(owner: string, paths: string[], now = Date.now()): Promise<ImageState[]> {
  const own = [...new Set(paths)].filter((path) => ownsPath(owner, path)).slice(0, 40);
  if (!own.length) return [];
  const { data, error } = await (await db()).from('exai_media_files').select('path,expires_at,expired_at').eq('account_id', owner).in('path', own);
  if (error) throw new Error('Picture state unavailable');
  const rows = new Map((data ?? []).map((row) => [row.path, row]));
  return own.map((path) => {
    const row = rows.get(path);
    const expired = Boolean(row && (row.expired_at || (row.expires_at && Date.parse(row.expires_at) <= now)));
    return { path, expiresAt: expired ? null : row?.expires_at ?? null, expired };
  });
}

/** "Save": the same stored file becomes permanent. Refused once the term has passed. */
export async function keepImage(owner: string, path: string, now = Date.now()): Promise<boolean> {
  if (!ownsPath(owner, path)) return false;
  const { data, error } = await (await db()).from('exai_media_files').update({ expires_at: null }).eq('account_id', owner).eq('path', path).is('deleted_at', null).is('expired_at', null).gt('expires_at', new Date(now).toISOString()).select('id');
  return !error && (data?.length ?? 0) === 1;
}

/** Seconds a signed address of this picture may live: never past its term; 0 when it has expired. */
export async function imageLinkSeconds(owner: string, path: string, wanted: number, now = Date.now()): Promise<number> {
  const [state] = await imageStates(owner, [path], now);
  if (!state) return 0;
  if (state.expired) return 0;
  if (!state.expiresAt) return wanted;
  return Math.max(1, Math.min(wanted, Math.floor((Date.parse(state.expiresAt) - now) / 1000)));
}

/** The scheduled job: removes expired unsaved pictures from storage. A failed removal is retried on the next run. */
export async function purgeExpiredImages(limit = 200): Promise<{ expired: number; removed: number }> {
  const client = await db();
  const { data, error } = await client.rpc('exai_claim_expired_images', { _limit: limit });
  if (error) throw new Error('Expired pictures unavailable');
  const rows = (data ?? []).filter((row) => /^(?:users\/)?[0-9a-f-]{36}\//.test(row.path));
  if (!rows.length) return { expired: 0, removed: 0 };
  const { error: failed } = await client.storage.from(AI_BUCKET).remove(rows.map((row) => row.path));
  if (failed) { console.error('EX AI expired pictures not removed; retried next run'); return { expired: rows.length, removed: 0 }; }
  const { error: marked } = await client.from('exai_media_files').update({ purged_at: new Date().toISOString() }).in('id', rows.map((row) => row.id)).not('expired_at', 'is', null);
  if (marked) console.error('EX AI expired pictures removed but not marked');
  return { expired: rows.length, removed: rows.length };
}
