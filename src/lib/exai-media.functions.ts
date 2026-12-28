import { createServerFn } from '@tanstack/react-start';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { MEDIA_CATEGORIES, type MediaFile } from './exai-media';
import { AI_BUCKET, ownsPath } from './ex-ai';
const ids = z.array(z.string().uuid()).min(1).max(30);
export const exaiMediaList = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ category: z.enum(['all', 'favorites', ...MEDIA_CATEGORIES]).default('all'), search: z.string().max(120).default(''), sort: z.enum(['date','size','type']).default('date'), offset: z.number().int().min(0).max(1000000).default(0) }).parse(v))
  .handler(async ({ data }): Promise<{ files: MediaFile[]; more: boolean }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const { accountFromRequest } = await import('./exai-account.server'); const account = await accountFromRequest(getRequest());
    if (!account) throw new Error('Unauthorized');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    let q = db.from('exai_media_files').select('id,path,name,mime,size_bytes,category,chat_id,created_at,favorite', { count: 'exact' }).eq('account_id', account.id).is('deleted_at', null).is('expires_at', null);
    if (data.category === 'favorites') q = q.eq('favorite', true); else if (data.category !== 'all') q = q.eq('category', data.category);
    if (data.search.trim()) q = q.ilike('name', `%${data.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
    q = q.order(data.sort === 'size' ? 'size_bytes' : data.sort === 'type' ? 'mime' : 'created_at', { ascending: data.sort === 'type' }).order('id', { ascending: true });
    const { data: files, count, error } = await q.range(data.offset, data.offset + 47);
    if (error) throw new Error('Media unavailable');
    return { files: files ?? [], more: data.offset + (files?.length ?? 0) < (count ?? 0) };
  });
export const exaiMediaUrl = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ id: z.string().uuid(), download: z.boolean().default(false) }).parse(v))
  .handler(async ({ data }): Promise<{ url: string }> => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const { accountFromRequest } = await import('./exai-account.server'); const account = await accountFromRequest(getRequest());
    if (!account) throw new Error('Unauthorized');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: file } = await db.from('exai_media_files').select('path,name').eq('id', data.id).eq('account_id', account.id).is('deleted_at', null).maybeSingle();
    if (!file || !ownsPath(account.id, file.path)) throw new Error('Not found');
    const { data: link, error } = await db.storage.from(AI_BUCKET).createSignedUrl(file.path, 600, data.download ? { download: file.name } : {});
    if (error || !link) throw new Error('File unavailable'); return { url: link.signedUrl };
  });
export const exaiMediaUpdate = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ ids, name: z.string().trim().min(1).max(120).optional(), favorite: z.boolean().optional(), remove: z.boolean().default(false) }).parse(v))
  .handler(async ({ data }) => {
    const { accountFromRequest } = await import('./exai-account.server'); const account = await accountFromRequest(getRequest());
    if (!account) throw new Error('Unauthorized');
    if (data.remove) { const { removeMedia } = await import('./exai-media.server'); return { ok: await removeMedia(account.id, data.ids) }; }
    if ((!data.name && data.favorite === undefined) || (data.name && data.ids.length !== 1)) return { ok: false };
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: rows, error } = await db.from('exai_media_files').update({ ...(data.name ? { name: data.name.replace(/[\u0000-\u001f/\\]/g, '') } : {}), ...(data.favorite !== undefined ? { favorite: data.favorite } : {}) }).eq('account_id', account.id).in('id', data.ids).is('deleted_at', null).select('id');
    return { ok: !error && rows?.length === new Set(data.ids).size };
  });

/** Backfill completed historic document answers without reading another account or calling AI. */
export const exaiMediaDocumentSources = createServerFn({ method: 'POST' })
  .validator((v: unknown) => z.object({ offset: z.number().int().min(0).max(1000000) }).parse(v))
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store');
    const { accountFromRequest } = await import('./exai-account.server'); const account = await accountFromRequest(getRequest());
    if (!account) throw new Error('Unauthorized');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: messages, count, error } = await db.from('exai_messages').select('id,body,exai_chats!inner(account_id)', { count: 'exact' }).eq('exai_chats.account_id', account.id).eq('role', 'assistant').like('body', '%:::doc %').order('created_at', { ascending: true }).order('id', { ascending: true }).range(data.offset, data.offset + 9);
    if (error) throw new Error('Documents unavailable');
    const rows = messages ?? [];
    const { data: kept, error: catalogError } = await db.from('exai_media_files').select('path').eq('account_id', account.id).in('message_id', rows.map((m) => m.id));
    if (catalogError) throw new Error('Documents unavailable');
    const paths = new Set((kept ?? []).map((m) => m.path));
    const { aiDocs } = await import('./ex-doc'); const { accountDocPath } = await import('./exai-doc-id');
    const pending: { id: string; body: string }[] = [];
    for (const m of rows) {
      const required = await Promise.all(aiDocs(m.body).map((doc) => accountDocPath(account.id, m.id, doc)));
      if (required.some((p) => !paths.has(p))) pending.push({ id: m.id, body: m.body });
    }
    return { messages: pending, scanned: rows.length, more: data.offset + rows.length < (count ?? 0) };
  });
