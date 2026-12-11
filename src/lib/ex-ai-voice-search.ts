/** What EX AI found on the internet during a voice call, shown in the web window of the voice page. */
export type VoicePhoto = { url: string; title: string; page: string };
export type VoiceSource = { title: string; url: string };
export type VoiceInfo = { title: string; points: string[]; sources: VoiceSource[] };

const IMAGE_HOST = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/[^\s"'<>?#]+\.(?:jpe?g|png|webp)$/i;
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const safeLink = (value: unknown) => (typeof value === 'string' && /^https:\/\/[^\s"'<>]{4,600}$/.test(value) ? value : '');

/** Only real pictures from the public media library's own host, each once, at most six unless the caller asks for more. */
export function voicePhotos(list: unknown, max = 6): VoicePhoto[] {
  const photos: VoicePhoto[] = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    // Tracking parameters are dropped; the address must then be a plain picture on the library's own hosts.
    const address = typeof row['url'] === 'string' ? (row['url'].split(/[?#]/)[0] ?? '') : '';
    const url = IMAGE_HOST.test(address) ? address : '';
    if (!url || photos.some((photo) => photo.url === url)) continue;
    photos.push({ url, title: clean(row['title'], 120), page: safeLink(row['page']) });
    if (photos.length >= max) break;
  }
  return photos;
}

/** A short answer card: a title, up to six short points and up to four https sources; `null` when there is nothing to show. */
export function voiceInfo(value: unknown): VoiceInfo | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const points = (Array.isArray(row['points']) ? row['points'] : []).map((point) => clean(point, 260)).filter(Boolean).slice(0, 6);
  if (!points.length) return null;
  const sources: VoiceSource[] = [];
  for (const item of Array.isArray(row['sources']) ? row['sources'] : []) {
    const source = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const url = safeLink(source['url']);
    if (!url || sources.some((old) => old.url === url)) continue;
    let host = '';
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { continue; }
    sources.push({ url, title: clean(source['title'], 80) || host });
    if (sources.length >= 4) break;
  }
  return { title: clean(row['title'], 100), points, sources };
}
