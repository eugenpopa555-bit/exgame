import { aiShownBody } from './ex-ai';

/** Live internet results shown inside the EX AI conversation: real photographs, sources, video facts and film cards. */
export type LiveStage = 'search' | 'read' | 'write';
export type LiveImage = { url: string; title: string; page: string; host: string; free: boolean };
export type LiveSource = { title: string; url: string; host: string };
export type LiveVideo = { title: string; channel: string; duration: string };
export type LiveFilm = {
  kind: 'movie' | 'tv'; title: string; original: string; year: string; overview: string;
  poster: string | null; backdrop: string | null; stills: string[]; genres: string[];
  minutes: number | null; seasons: number | null; rating: number | null; votes: number;
  cast: { name: string; role: string; photo: string | null }[];
  trailer: string | null;
  similar: { title: string; year: string; poster: string | null }[];
  watch: { country: string; link: string; offers: { name: string; logo: string | null; kind: 'stream' | 'free' | 'rent' | 'buy' }[] } | null;
  page: string;
};

export const LIVE_QUERY_MAX = 80;
const GALLERY = /^[ \t>*\-\d.)#]*🖼\uFE0F?[ \t]*\*{0,2}[ \t]*([^*\n]{2,80}?)[ \t]*\*{0,2}[ \t]*$/gmu;
const SOURCE = /^[ \t>*\-\d.)#]*🌐[ \t]*\[([^\]\n]{1,200})\]\((https:\/\/[^\s)<>"']{4,600})\)[ \t]*$/gmu;
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The photo searches an answer asks for with its 🖼 lines, at most two. */
export function aiGalleries(body: string): string[] {
  const found: string[] = [];
  for (const hit of body.matchAll(GALLERY)) {
    const query = clean(hit[1], LIVE_QUERY_MAX);
    if (query.length >= 2 && !found.some((old) => old.toLowerCase() === query.toLowerCase())) found.push(query);
    if (found.length >= 2) break;
  }
  return found;
}

/** The pages an answer names as its sources with 🌐 lines: https only, each once, at most six. */
export function aiSources(body: string): LiveSource[] {
  const found: LiveSource[] = [];
  for (const hit of body.matchAll(SOURCE)) {
    let url: URL;
    try { url = new URL(hit[2]!); } catch { continue; }
    if (url.protocol !== 'https:' || url.username || url.password || found.some((old) => old.url === url.href)) continue;
    const host = url.hostname.replace(/^www\./, '');
    found.push({ url: url.href, host, title: clean(hit[1]!.replace(/[*_`]/g, ''), 120) || host });
    if (found.length >= 6) break;
  }
  return found;
}

/** The answer as text: the photo and source lines are drawn as cards below it, so they are left out here. */
export const liveShownBody = (body: string) => aiShownBody(body.replace(GALLERY, '').replace(SOURCE, ''));

const NOT_A_PHOTO = /logo|icon|sprite|favicon|avatar|placeholder|spacer|pixel|blank|badge|emoji|(?:^|[/_-])\d{1,2}px-|\.(?:svg|gif|ico)(?:$|[?#])/i;

/**
 * Photographs found on the internet: plain https pictures, each once, never logos or icons.
 * A picture counts as free to download only when it sits in the shared media library.
 */
export function liveImages(list: unknown, max = 18): LiveImage[] {
  const images: LiveImage[] = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    let url: URL, page: URL;
    try { url = new URL(String(row['url'] ?? '')); page = new URL(String(row['page'] ?? '')); } catch { continue; }
    if (url.protocol !== 'https:' || page.protocol !== 'https:' || url.username || url.password || url.href.length > 600 || page.href.length > 600) continue;
    // Only the shared media library holds freely licensed pictures; an edition's own folder also holds posters under fair use.
    const free = /(?:^|\.)wikimedia\.org$/.test(url.hostname) && url.pathname.startsWith('/wikipedia/commons/');
    if (/(?:^|\.)wikimedia\.org$/.test(url.hostname)) url.search = '';
    if (NOT_A_PHOTO.test(url.pathname + url.search) || images.some((old) => old.url === url.href)) continue;
    const host = page.hostname.replace(/^www\./, '');
    images.push({ url: url.href, page: page.href, host, free, title: clean(row['title'], 120) || host });
    if (images.length >= max) break;
  }
  return images;
}

/** A video length as the player shows it: "PT1H2M3S" becomes "1:02:03"; an unknown length is empty. */
export function videoClock(iso: unknown): string {
  const hit = typeof iso === 'string' ? /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso) : null;
  if (!hit) return '';
  const total = Number(hit[1] ?? 0) * 86400 + Number(hit[2] ?? 0) * 3600 + Number(hit[3] ?? 0) * 60 + Number(hit[4] ?? 0);
  if (!total) return '';
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** A search provider key from Admin: one unbroken token; anything else is refused. */
export function searchKey(raw: unknown): string | null {
  const key = String(raw ?? '').trim();
  return key.length >= 16 && key.length <= 600 && !/\s/.test(key) ? key : null;
}
