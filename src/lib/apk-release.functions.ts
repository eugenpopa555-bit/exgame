import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { APK_BUCKET, APK_MAX_BYTES, APK_PATH, announcesRelease, apkChannel, validRelease, type ApkChannel } from './apk-info';
import { announceRelease, apkDownloadUrl, currentApk } from './apk-release.server';

async function requireAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc('has_role', { _user_id: ctx.userId, _role: 'superadmin' });
  if (!data) throw new Error('forbidden');
}
async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}
const view = (r: Awaited<ReturnType<typeof currentApk>>) => r ? { versionName: r.versionName, versionCode: r.versionCode, sizeBytes: r.sizeBytes, createdAt: r.createdAt } : null;

/** Superadmin: the installer currently offered on the download page. */
export const apkReleaseStatus = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => { await requireAdmin(context); return { current: view(await currentApk()), pc: view(await currentApk('pc')) }; });

/** Public: whether a computer (BlueStacks) installer is offered, with its version only. */
export const pcApkAvailable = createServerFn({ method: 'GET' })
  .handler(async () => {
    try { const pc = await currentApk('pc'); return { versionName: pc?.versionName ?? null }; }
    catch { return { versionName: null }; }
  });

/** Superadmin: makes an uploaded installer the public one and removes the installers it replaces. */
export const apkReleasePublish = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: { path: string; versionName: string; versionCode: number }) => ({ path: String(d.path ?? ''), versionName: String(d.versionName ?? '').trim(), versionCode: Number(d.versionCode) }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (!APK_PATH.test(data.path) || !validRelease(data.versionName, data.versionCode)) return { ok: false as const, error: 'invalid' as const };
    const db = await admin();
    const name = data.path.split('/')[1]!;
    const { data: found } = await db.storage.from(APK_BUCKET).list('android', { search: name, limit: 5 });
    const size = Number(found?.find((o) => o.name === name)?.metadata?.['size'] ?? 0);
    if (!size) return { ok: false as const, error: 'missing' as const };
    const discard = async () => { await db.storage.from(APK_BUCKET).remove([data.path]); };
    const link = await apkDownloadUrl(data.path);
    const head = link ? await fetch(link, { headers: { Range: 'bytes=0-3' } }).then(async (r) => new Uint8Array(await r.arrayBuffer())).catch(() => null) : null;
    // Every APK is a zip archive: reject anything else before it can reach players.
    if (size < 1_000_000 || size > APK_MAX_BYTES || !head || head[0] !== 0x50 || head[1] !== 0x4b) { await discard(); return { ok: false as const, error: 'not_apk' as const }; }
    // The computer build keeps its own slot and never replaces or announces over the phone installer.
    const channel = apkChannel(data.versionName);
    const before = await currentApk(channel);
    if (before && data.versionCode < before.versionCode) { await discard(); return { ok: false as const, error: 'older' as const, currentCode: before.versionCode }; }
    const { error } = await db.from('app_releases').insert({ version_name: data.versionName, version_code: data.versionCode, path: data.path, size_bytes: size, uploaded_by: context.userId, channel });
    if (error) { await discard(); return { ok: false as const, error: 'failed' as const }; }
    const { data: old } = await db.from('app_releases').select('id, path').eq('channel', channel).neq('path', data.path);
    if (old?.length) {
      await db.from('app_releases').delete().in('id', old.map((o) => o.id));
      await db.storage.from(APK_BUCKET).remove(old.map((o) => o.path));
    }
    await db.from('audit_logs').insert({ admin_id: context.userId, action: 'apk_publish', target: data.versionName, details: { versionCode: data.versionCode, size, channel } });
    const announced = channel === 'phone' && announcesRelease(before?.versionCode ?? null, data.versionCode) ? await announceRelease(context.userId, data.versionName) : null;
    return { ok: true as const, channel, current: view(await currentApk(channel)), announced: announced?.recipients ?? 0 };
  });

/** Superadmin: removes the uploaded installer; the download page returns to the built-in one. */
export const apkReleaseRemove = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((d: { channel?: string } | undefined): { channel: ApkChannel } => ({ channel: d?.channel === 'pc' ? 'pc' : 'phone' }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: rows } = await db.from('app_releases').select('id, path, version_name').eq('channel', data.channel);
    if (rows?.length) {
      await db.from('app_releases').delete().in('id', rows.map((r) => r.id));
      await db.storage.from(APK_BUCKET).remove(rows.map((r) => r.path));
      await db.from('audit_logs').insert({ admin_id: context.userId, action: 'apk_remove', target: rows[0]!.version_name, details: { channel: data.channel } });
    }
    return { ok: true as const };
  });
