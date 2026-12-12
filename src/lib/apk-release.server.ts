import { APK_BUCKET, PC_APK_FILE, releaseAnnouncement, type ApkChannel } from './apk-info';

export type PublishedApk = { id: string; versionName: string; versionCode: number; path: string; sizeBytes: number; createdAt: string };

/** The installer the administrator published last for a channel, if any. Server-only: the table has no client access. */
export async function currentApk(channel: ApkChannel = 'phone'): Promise<PublishedApk | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_releases').select('id, version_name, version_code, path, size_bytes, created_at').eq('channel', channel).order('created_at', { ascending: false }).limit(1);
  if (error) throw error;
  const row = data?.[0];
  return row ? { id: row.id, versionName: row.version_name, versionCode: row.version_code, path: row.path, sizeBytes: Number(row.size_bytes), createdAt: row.created_at } : null;
}

/** Short-lived private download link; the bucket itself stays closed. */
export async function apkDownloadUrl(path: string, channel: ApkChannel = 'phone'): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.storage.from(APK_BUCKET).createSignedUrl(path, 600, { download: channel === 'pc' ? PC_APK_FILE : 'Exgame.apk' });
  return data?.signedUrl ?? null;
}

/** Tells every player (inbox, phone, Telegram) that a newer installer is out. Never fails the publish itself. */
export async function announceRelease(adminId: string, versionName: string): Promise<{ recipients: number; queued: number } | null> {
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const text = releaseAnnouncement(versionName);
    const { data, error } = await supabaseAdmin.rpc('send_global_announcement_with_link', { _ro: text.ro, _ru: text.ru, _event: crypto.randomUUID(), _admin: adminId, _link_label: text.linkLabel, _link_url: text.linkUrl });
    if (error) { console.error('apk announcement failed', error.message); return null; }
    return { recipients: data?.[0]?.recipients ?? 0, queued: data?.[0]?.queued ?? 0 };
  } catch (e) { console.error('apk announcement failed', e); return null; }
}
