import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { searchKey } from './ex-live';

// Key values never leave the server: these functions return only whether a provider is ready.

async function requireAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc('has_role', { _user_id: ctx.userId, _role: 'superadmin' });
  if (!data) throw new Error('forbidden');
}
const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin;

export type SearchProviders = { web: boolean; videos: boolean; films: 'admin' | 'secret' | 'none'; filmsSavedAt: string | null };

/** Which search services EX AI can use right now. */
export const adminSearchProviders = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SearchProviders> => {
    await requireAdmin(context);
    const { tmdbKey } = await import('./ex-live.server');
    const films = await tmdbKey();
    return { web: !!process.env['EXA_CONNECTION_KEY'], videos: !!process.env['UDC_YOUTUBE_DATA_API_API_KEY'], films: films?.source ?? 'none', filmsSavedAt: films?.updatedAt ?? null };
  });

/** Saves the film service key after the service itself confirms it works. */
export const adminSaveFilmKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .validator((data: { key: string }) => ({ key: searchKey(data.key) }))
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; error: 'invalid' | 'unreachable' }> => {
    await requireAdmin(context);
    if (!data.key) return { ok: false, error: 'invalid' };
    const { probeTmdb } = await import('./ex-live.server');
    const probe = await probeTmdb(data.key);
    if (probe !== 'ok') return { ok: false, error: probe };
    const db = await admin();
    const { error } = await db.from('exai_search_keys').upsert({ provider: 'tmdb', key_value: data.key, updated_by: context.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error('save_failed');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'search_key_save', target: 'tmdb', details: {} });
    return { ok: true };
  });

export const adminDeleteFilmKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: boolean }> => {
    await requireAdmin(context);
    const db = await admin();
    const { error } = await db.from('exai_search_keys').delete().eq('provider', 'tmdb');
    if (error) throw new Error('save_failed');
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'search_key_delete', target: 'tmdb', details: {} });
    return { ok: true };
  });

/** Asks the film service whether the key in use still works. */
export const adminTestFilmKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ result: 'ok' | 'invalid' | 'unreachable' | 'missing' }> => {
    await requireAdmin(context);
    const { probeTmdb, tmdbKey } = await import('./ex-live.server');
    const access = await tmdbKey();
    return { result: access ? await probeTmdb(access.key) : 'missing' };
  });
