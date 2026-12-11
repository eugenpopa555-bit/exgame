import { safeLink } from './ex-ai-voice-search';

/** EX Search: the search page opened from EX AI with a swipe to the left. */
export type SearchKind = 'web' | 'images' | 'videos';
export type WebResult = { title: string; url: string; host: string; snippet: string; date: string };
export const SEARCH_QUERY_MAX = 160;
export const SEARCH_SHORTCUTS_MAX = 12;

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** What the player typed, trimmed to one short line; empty means there is nothing to search. */
export const searchQuery = (value: unknown) => clean(value, SEARCH_QUERY_MAX);

/** Only https pages, each once, with plain-text titles and snippets. */
export function webResults(list: unknown, max = 12): WebResult[] {
  const results: WebResult[] = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const url = safeLink(row['url']);
    if (!url || results.some((old) => old.url === url)) continue;
    let host = '';
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { continue; }
    const date = typeof row['date'] === 'string' && /^\d{4}-\d{2}-\d{2}/.test(row['date']) ? row['date'].slice(0, 10) : '';
    results.push({ url, host, title: clean(row['title'], 140) || host, snippet: clean(typeof row['snippet'] === 'string' ? row['snippet'].replace(/[|#*`]+|-{3,}|\[\.{3}\]/g, ' ') : '', 320), date });
    if (results.length >= max) break;
  }
  return results;
}

/** A shortcut address the player typed: "site.com" becomes https; anything that is not a plain https page is refused. */
export function shortcutLink(value: string): string | null {
  const text = value.trim();
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null;
    return safeLink(url.href) && url.href.length <= 300 ? url.href : null;
  } catch { return null; }
}

/** A quick, mostly horizontal finger movement; slow drags and scrolling are not a swipe. */
export function swipeSide(dx: number, dy: number, ms: number): 'left' | 'right' | null {
  if (ms > 700 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return null;
  return dx < 0 ? 'left' : 'right';
}

/** Search ideas shown from the handle at the bottom of the page. */
export const SEARCH_IDEAS: readonly [string[], string[]] = [
  ['Free Fire setări sensibilitate', 'Free Fire actualizare nouă', 'Cele mai bune arme Free Fire', 'Filme noi 2026', 'Știri gaming azi', 'Cele mai bune telefoane pentru jocuri'],
  ['Free Fire настройки чувствительности', 'Free Fire новое обновление', 'Лучшее оружие Free Fire', 'Новые фильмы 2026', 'Игровые новости сегодня', 'Лучшие телефоны для игр'],
];
