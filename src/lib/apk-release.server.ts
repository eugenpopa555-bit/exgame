import { APK_BUCKET } from './apk-info';

export type PublishedApk = { id: string; versionName: string; versionCode: number; path: string; sizeBytes: number; createdAt: string };

/** The installer the administrator published last, if any. Server-only: the table has no client access. */
export async function currentApk(): Promise<PublishedApk | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_releases').select('id, version_name, version_code, path, size_bytes, created_at').order('created_at', { ascending: false }).limit(1);
  if (error) throw error;
  const row = data?.[0];
  return row ? { id: row.id, versionName: row.version_name, versionCode: row.version_code, path: row.path, sizeBytes: Number(row.size_bytes), createdAt: row.created_at } : null;
}

/** Short-lived private download link; the bucket itself stays closed. */
export async function apkDownloadUrl(path: string): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.storage.from(APK_BUCKET).createSignedUrl(path, 600, { download: 'Exgame.apk' });
  return data?.signedUrl ?? null;
}
