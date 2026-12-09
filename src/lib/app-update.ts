// Android in-app update check for the EX GAMING Capacitor wrapper.
// The administrator-published APK is the only release source used by installed apps.

export const SITE_FEED_URL = '/api/public/android-version';

export interface UpdateFeed {
  versionCode: number;
  versionName: string;
  changes: string[];
  apkUrl: string;
}

/** Parse and validate the public Admin release feed. Returns null on any malformed field. */
export function parseUpdateFeed(raw: unknown): UpdateFeed | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = raw as Record<string, unknown>;
  const versionCode = Number(data['versionCode']);
  const versionName = typeof data['versionName'] === 'string' ? data['versionName'].trim() : '';
  const apkUrl = typeof data['apkUrl'] === 'string' ? data['apkUrl'].trim() : '';
  if (!Number.isInteger(versionCode) || versionCode <= 0) return null;
  if (!versionName) return null;
  if (!/^https:\/\//.test(apkUrl)) return null;
  const changesRaw = data['changes'];
  const changes = Array.isArray(changesRaw)
    ? changesRaw.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : typeof changesRaw === 'string' && changesRaw.trim()
      ? [changesRaw.trim()]
      : [];
  return { versionCode, versionName, changes, apkUrl };
}

/** True when the Admin feed describes a version newer than the installed build. */
export function isNewerVersion(installedVersionCode: number, feed: UpdateFeed): boolean {
  return Number.isInteger(installedVersionCode) && feed.versionCode > installedVersionCode;
}

/** Fetch the feed with a short timeout; network/JSON errors resolve to null (silent). */
export async function fetchUpdateFeed(url: string = SITE_FEED_URL): Promise<UpdateFeed | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!response.ok) return null;
    return parseUpdateFeed(await response.json());
  } catch {
    return null;
  }
}

/** Oldest Android build signed like the current public installer; earlier builds cannot be updated in place. */
export const MIN_ANDROID_BUILD = 6;

/** True when the installed build must be removed and installed again from the download page. */
export function needsReinstall(installedVersionCode: number): boolean {
  return Number.isInteger(installedVersionCode) && installedVersionCode > 0 && installedVersionCode < MIN_ANDROID_BUILD;
}

export interface UpdateStatus {
  /** Running inside the installed Android app (never true in a browser). */
  native: boolean;
  /** Newest Admin-published build, when one is known. */
  feed: UpdateFeed | null;
  /** The installed build should see the update screen. */
  required: boolean;
  /** A normal new release may be postponed; legacy reinstalls without an Admin feed cannot. */
  canSkip: boolean;
}

/** Decides whether the installed app sees the update screen. Browsers and unknown builds are never blocked. */
export function updateStatus(native: boolean, installedVersionCode: number | null, feed: UpdateFeed | null): UpdateStatus {
  const installed = installedVersionCode ?? Number.NaN;
  const newer = feed !== null && isNewerVersion(installed, feed);
  const required = native && Number.isInteger(installed) && installed > 0 && (needsReinstall(installed) || newer);
  return { native, feed, required, canSkip: required && newer };
}
