/**
 * Video links and shared clips in the EX AI chat. A YouTube link can be watched by Gemini directly;
 * other networks do not hand out the video file for a link, so the person attaches the clip instead.
 */
export const CLIP_VIDEO_MAX = 24 * 1024 * 1024;
export const CLIP_DAILY = 15;
export const CLIP_TOTAL_DAILY = 150;
/** The only address the Android app serves a shared video file from, for the page to read once. */
export const SHARE_FILE_ORIGIN = 'https://exai.share.local';

export type ClipLink = { platform: 'YouTube' | 'TikTok' | 'Instagram' | 'Facebook' | 'X'; url: string; watchable: boolean };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** The first social video link in a message; a YouTube link is rewritten to its plain watch address. */
export function clipLink(text: string): ClipLink | null {
  for (const hit of text.slice(0, 4000).match(/https?:\/\/[^\s<>"'`)\]]+/gi) ?? []) {
    let at: URL;
    try { at = new URL(hit.replace(/[.,!?;:]+$/, '')); } catch { continue; }
    if (at.protocol !== 'https:' && at.protocol !== 'http:') continue;
    const host = at.hostname.toLowerCase().replace(/^(www|m|mobile|music)\./, '');
    const path = at.pathname;
    if (host === 'youtu.be' || host === 'youtube.com') {
      const parts = path.split('/').filter(Boolean);
      const id = host === 'youtu.be' ? parts[0] : path === '/watch' ? at.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(parts[0] ?? '') ? parts[1] : null;
      if (id && YT_ID.test(id)) return { platform: 'YouTube', url: `https://www.youtube.com/watch?v=${id}`, watchable: true };
      continue;
    }
    const link = `https://${at.host}${path}${at.search}`.slice(0, 600);
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return { platform: 'TikTok', url: link, watchable: false };
    if ((host === 'instagram.com' || host === 'instagr.am') && /^\/(?:[^/]+\/)?(?:reels?|p|tv|share)\//.test(path)) return { platform: 'Instagram', url: link, watchable: false };
    if (host === 'fb.watch' || ((host === 'facebook.com' || host === 'fb.com') && /\/(?:watch|reel|videos|share\/[vr])(?:\/|$)/.test(path))) return { platform: 'Facebook', url: link, watchable: false };
    if ((host === 'x.com' || host === 'twitter.com') && /\/status\/\d+/.test(path)) return { platform: 'X', url: link, watchable: false };
  }
  return null;
}

export const isClipFile = (mime: string) => mime.startsWith('video/');

/** A video judged by its first bytes: MP4/MOV family or WebM. Audio-only MP4 is not a video. */
export function clipFileKind(bytes: Uint8Array): { ext: string; mime: string } | null {
  const word = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length > 12 && word(4) === 'ftyp') {
    const brand = word(8);
    if (brand.startsWith('M4A') || brand.startsWith('M4B')) return null;
    return brand === 'qt  ' ? { ext: 'mov', mime: 'video/quicktime' } : { ext: 'mp4', mime: 'video/mp4' };
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return { ext: 'webm', mime: 'video/webm' };
  return null;
}

export type SharedInput = { text: string; file: { url: string; name: string } | null };

/** What the phone's Share menu handed to EX AI: a link or words, and at most one video file served by the app itself. */
export function sharedInput(input: unknown): SharedInput | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const text = typeof raw['text'] === 'string' ? raw['text'].replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 2000) : '';
  let file: SharedInput['file'] = null;
  const given = raw['file'];
  if (given && typeof given === 'object') {
    const item = given as Record<string, unknown>;
    const url = item['url'];
    if (typeof url === 'string' && /^https:\/\/exai\.share\.local\/[0-9a-f]{32}$/.test(url)) {
      const name = (typeof item['name'] === 'string' ? item['name'] : '').replace(/[\u0000-\u001f/\\]/g, '').trim().slice(0, 80) || 'video.mp4';
      file = { url, name };
    }
  }
  return text || file ? { text, file } : null;
}
