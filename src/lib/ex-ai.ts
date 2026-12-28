/** Shared, pure rules for the EX AI chat: limits, attachment checks and the stream protocol. */
export const AI_BUCKET = 'ai-chat';
export const AI_TEXT_MAX = 4000;
export const AI_ATTACH_MAX = 4;
export const AI_FILE_MAX = 8 * 1024 * 1024;
/** Daily caps per player; the owner pays for every answer and image. */
export const AI_DAILY_MESSAGES = 300;
export const AI_DAILY_IMAGES = 2;
export const AI_FILE_TYPES: Record<string, string> = { pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', log: 'text/plain' };

export type AiAttachment = { kind: 'image' | 'file'; path: string; name: string; mime: string; generated?: boolean; prompt?: string };
export type AiMessage = { id: string; role: 'user' | 'assistant'; body: string; attachments: AiAttachment[]; created_at: string; liked?: boolean; topic?: import('./ex-ai-topics').AiTopicId };
export type AiThread = { id: string; title: string; pinned: boolean; archived: boolean; locked: boolean; updated_at: string };

/** What the chat endpoint streams back, one JSON object per line. */
export type AiStreamEvent =
  | { t: 'thread'; id: string; title: string; userMessageId: string }
  | { t: 'delta'; text: string }
  | { t: 'drawing' }
  | { t: 'searching' }
  | { t: 'stage'; stage: 'search' | 'read' | 'write' | 'watch' }
  | { t: 'image'; attachment: AiAttachment }
  | { t: 'done'; id: string; body: string }
  | { t: 'ideas'; items: string[] }
  | { t: 'error'; code: AiErrorCode }
  | { t: 'ping' };
export type AiErrorCode = 'limit' | 'image_limit' | 'credits' | 'busy' | 'refused' | 'failed';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

/** A stored file belongs to a player only when it sits directly in that player's own folder. */
export function ownsPath(userId: string, path: unknown): path is string {
  if (typeof path !== 'string' || !isUuid(userId)) return false;
  const legacy = path.startsWith(`${userId}/`) ? path.slice(userId.length + 1) : null;
  const match = new RegExp(`^users/${userId}/(?:images|videos|pdf|audio|documents|other)/([\\w-]{1,80}\\.[a-z0-9]{2,5})$`, 'i').exec(path);
  return !!match || (legacy !== null && /^[\w-]{1,80}\.[a-z0-9]{2,5}$/i.test(legacy));
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Repairs attachments read from the database or sent by a browser; anything malformed is dropped. */
export function parseAttachments(value: unknown, userId?: string): AiAttachment[] {
  if (!Array.isArray(value)) return [];
  const out: AiAttachment[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const kind = item['kind'] === 'image' ? 'image' : item['kind'] === 'file' ? 'file' : null;
    const path = item['path'];
    if (!kind || typeof path !== 'string' || (userId ? !ownsPath(userId, path) : !path)) continue;
    const prompt = text(item['prompt'], 600);
    out.push({ kind, path, name: text(item['name'], 80) || 'fișier', mime: text(item['mime'], 80), ...(item['generated'] === true ? { generated: true } : {}), ...(prompt ? { prompt } : {}) });
    if (out.length >= AI_ATTACH_MAX) break;
  }
  return out;
}

/** The assistant ends an answer with this mark and a few follow-up ideas; players never see the line. */
export const AI_IDEAS_MARK = '§§';
/** Separates the visible answer from the follow-up ideas, holding back a mark that is still arriving. */
export function splitIdeas(raw: string): { body: string; ideas: string[] } {
  const at = raw.indexOf(AI_IDEAS_MARK);
  if (at < 0) return { body: raw.endsWith('§') ? raw.slice(0, -1) : raw, ideas: [] };
  const ideas = raw.slice(at + AI_IDEAS_MARK.length).split(/[|\n]/).map((idea) => idea.replace(/\s+/g, ' ').replace(/^[\s\-•*\d.)]+/, '').trim().slice(0, 60)).filter(Boolean).slice(0, 3);
  return { body: raw.slice(0, at), ideas };
}
/** Shown under an answer that came without its own ideas, such as a reopened conversation. */
export const AI_FALLBACK_IDEAS: [string[], string[]] = [['Explică mai simplu', 'Dă-mi un exemplu', 'Spune-mi mai multe'], ['Объясни проще', 'Приведи пример', 'Расскажи подробнее']];

/** The first words of the first message name the conversation. */
export function threadTitle(message: string, fallback: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.length > 48 ? `${clean.slice(0, 47).trimEnd()}…` : clean;
}

export function fileType(name: string): { ext: string; mime: string } | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const mime = AI_FILE_TYPES[ext];
  return mime ? { ext, mime } : null;
}

/** Splits buffered stream text into complete events, returning the unfinished tail. */
export function readEvents(buffer: string): { events: AiStreamEvent[]; rest: string } {
  const lines = buffer.split('\n');
  const rest = lines.pop() ?? '';
  const events: AiStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try { const event = JSON.parse(line) as AiStreamEvent; if (event && typeof event.t === 'string') events.push(event); } catch { /* A damaged line is skipped. */ }
  }
  return { events, rest };
}

export const AI_ERRORS: Record<AiErrorCode, [string, string]> = {
  limit: [`Ai atins limita de ${AI_DAILY_MESSAGES} de mesaje pe zi. Revino mâine.`, `Ты достиг лимита в ${AI_DAILY_MESSAGES} сообщений в день. Возвращайся завтра.`],
  image_limit: [`Ai atins limita de ${AI_DAILY_IMAGES} imagini pe zi. Încearcă din nou mâine.`, `Ты достиг лимита в ${AI_DAILY_IMAGES} изображений в день. Попробуй завтра.`],
  credits: ['EX AI este oprit temporar pentru a nu consuma credit suplimentar.', 'EX AI временно остановлен, чтобы не расходовать дополнительные кредиты.'],
  busy: ['EX AI este foarte ocupat acum. Încearcă din nou peste puțin timp.', 'EX AI сейчас очень занят. Попробуй чуть позже.'],
  refused: ['Nu pot ajuta cu această cerere.', 'Я не могу помочь с этим запросом.'],
  failed: ['Nu am putut răspunde. Încearcă din nou.', 'Не удалось ответить. Попробуй ещё раз.'],
};

/** Archived chats remain saved, but are shown only in their own list. */
export function visibleAiThreads(threads: AiThread[], archived: boolean, search: string): AiThread[] {
  const q = search.trim().toLowerCase();
  return threads.filter((thread) => thread.archived === archived && (!q || thread.title.toLowerCase().includes(q)));
}
export const validAiCode = (code: string) => /^[0-9]{6}$/.test(code);

/** One-tap shortcuts shown under an answer: a known public platform or a page of this app. */
export type AiAction = { kind: 'web' | 'app'; platform: string; label: string; target: string };
const AI_PLATFORMS: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, 'Instagram'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/, 'Facebook'], [/(^|\.)(t\.me|telegram\.me)$/, 'Telegram'], [/(^|\.)(wa\.me|whatsapp\.com)$/, 'WhatsApp'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'X'], [/(^|\.)discord\.(gg|com)$/, 'Discord'], [/(^|\.)twitch\.tv$/, 'Twitch'], [/(^|\.)google\.com$/, 'Google'],
];
/** App pages the assistant may send a player to; anything else on the app's address is ignored. */
export const AI_APP_PAGES = { '/': ['Acasă', 'Главная'], '/turneu': ['Turneu', 'Турнир'], '/mesaje': ['Mesaje', 'Сообщения'], '/clanuri': ['Clanuri', 'Кланы'], '/profil': ['Profil', 'Профиль'], '/gaming': ['Jocuri', 'Игры'], '/gaming/roata-norocului': ['Roata norocului', 'Колесо удачи'], '/shop': ['Magazin', 'Магазин'], '/sensi': ['FF SENSI', 'FF SENSI'], '/stiri': ['Știri', 'Новости'], '/suport': ['Suport', 'Поддержка'], '/notificari': ['Notificări', 'Уведомления'], '/kw-cauta': ['Caută KW', 'Найти KW'], '/kw-cerere': ['Cerere KW', 'Заявка KW'], '/kw-cereri': ['Cereri KW deschise', 'Открытые запросы KW'], '/muzica': ['Muzică', 'Музыка'], '/cartonase': ['Cartonașe', 'Билеты'], '/banca': ['Banca de monede', 'Банк монет'], '/album': ['Albumul de cărți', 'Альбом карт'], '/descarca': ['Descarcă aplicația', 'Скачать приложение'], '/gaming/dame': ['EX Dame rusești', 'EX Русские шашки'], '/gaming/ex-runner': ['EX RUNNER', 'EX RUNNER'], '/gaming/ex-jump': ['EX FLAME JUMP', 'EX FLAME JUMP'], '/gaming/ex-dash': ['EX PENGUIN DASH', 'EX PENGUIN DASH'], '/gaming/ex-swing': ['EX DRAGON SWING', 'EX DRAGON SWING'], '/gaming/ex-puzzle': ['EX PUZZLE', 'EX PUZZLE'], '/gaming/diamond-racing': ['EX DIAMOND RACING', 'EX DIAMOND RACING'], '/gaming/piano-tiles': ['EX PIANO TILES', 'EX PIANO TILES'], '/gaming/last-zone': ['EX LAST ZONE', 'EX LAST ZONE'], '/gaming/combat-3d': ['EX COMBAT 3D', 'EX COMBAT 3D'], '/gaming/retakes-io': ['RETAKES.IO', 'RETAKES.IO'] } as const;
export type AiAppPage = keyof typeof AI_APP_PAGES;
const APP_HOSTS = new Set(['exgame.app', 'www.exgame.app']);

/** Platform name of a public https address, used to draw its logo beside a link. */
export function aiPlatform(address: string): string | null {
  let url: URL;
  try { url = new URL(address); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  return AI_PLATFORMS.find(([rule]) => rule.test(host))?.[1] ?? null;
}

/** YouTube video ids an answer links to, played inside the chat; at most two. */
export function aiVideos(body: string): string[] {
  const ids: string[] = [];
  for (const hit of body.matchAll(/https:\/\/[^\s<>()\]"']{1,600}/g)) {
    let url: URL;
    try { url = new URL(hit[0].replace(/[.,;:!?]+$/, '')); } catch { continue; }
    if (url.username || url.password) continue;
    const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    const id = host === 'youtu.be' ? url.pathname.slice(1)
      : host === 'youtube.com' || host === 'youtube-nocookie.com'
        ? url.pathname === '/watch' ? url.searchParams.get('v') ?? '' : /^\/(shorts|embed|live)\/([^/]+)/.exec(url.pathname)?.[2] ?? ''
        : '';
    if (/^[\w-]{11}$/.test(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= 2) break;
  }
  return ids;
}

/** Uses the answer's actual link label as a favorite title, never an invented artist. */
export function aiVideoTracks(body: string): { videoId: string; title: string; channelTitle: string }[] {
  return aiVideos(body).map(videoId => {
    let title = videoId;
    for (const hit of body.matchAll(/\[([^\]\n]{1,300})\]\((https:\/\/[^\s)]{1,600})\)/g)) {
      if (hit[2] && aiVideos(hit[2]).includes(videoId) && hit[1] && !/^(?:youtube(?:\.com)?|vezi.*|deschide.*|watch.*|смотреть.*)$/i.test(hit[1])) {
        title = hit[1].replace(/[*_`]/g, '').trim() || videoId;
        break;
      }
    }
    return { videoId, title: title.slice(0, 300), channelTitle: '' };
  });
}

/** Answer text as shown: without bare site-name citations and without lines that only repeat a video already played below. */
export function aiShownBody(body: string): string {
  return body
    .replace(/[ \t]*\(\s*\[[\w-]+(?:\.[\w-]+)+\]\(https:\/\/[^\s)]{1,600}\)\s*\)/g, '')
    .replace(/^[ \t]*(?:[-*•][ \t]+)?\[[^\]\n]{1,120}\]\((https:\/\/[^\s)]{1,600})\)[ \t]*\n?/gm, (line, address: string) => aiVideos(address).length ? '' : line)
    .replace(/\n{3,}/g, '\n\n').trim();
}

/** Finds up to three safe shortcuts among the links of an answer; only https addresses qualify. */
export function aiActions(body: string, ru = false): AiAction[] {
  const out: AiAction[] = [];
  const seen = new Set<string>();
  const links = /\[([^\]\n]{1,120})\]\((https:\/\/[^\s)]{1,600})\)|(https:\/\/[^\s<>()\]"']{1,600})/g;
  for (const hit of body.matchAll(links)) {
    const address = (hit[2] ?? hit[3] ?? '').replace(/[.,;:!?]+$/, '');
    let url: URL;
    try { url = new URL(address); } catch { continue; }
    if (url.protocol !== 'https:' || url.username || url.password) continue;
    const host = url.hostname.toLowerCase();
    if (APP_HOSTS.has(host)) {
      const page = (url.pathname.replace(/\/+$/, '') || '/') as AiAppPage;
      const names = Object.hasOwn(AI_APP_PAGES, page) ? AI_APP_PAGES[page] : null;
      if (!names || seen.has(page)) continue;
      seen.add(page);
      out.push({ kind: 'app', platform: 'EX GAMING', label: names[ru ? 1 : 0], target: page });
    } else {
      const platform = AI_PLATFORMS.find(([rule]) => rule.test(host))?.[1];
      // A label that is only a site name is a source citation, not a place the player asked to open.
      if (!platform || seen.has(url.href) || /^[\w-]+(\.[\w-]+)+$/.test((hit[1] ?? '').trim())) continue;
      seen.add(url.href);
      const label = (hit[1] ?? '').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
      out.push({ kind: 'web', platform, label: label && !/^https?:/i.test(label) && label.toLowerCase() !== platform.toLowerCase() ? label : '', target: url.href });
    }
    if (out.length >= 3) break;
  }
  return out;
}

/** A film, series or anime an answer recommends, read from its "🎬 **Title** (year)" lines. */
export type AiFilm = { title: string; year: string };
export function aiFilms(body: string): AiFilm[] {
  const films: AiFilm[] = [];
  for (const hit of body.matchAll(/^[\s>*\-\d.)#]*🎬\s*\**\s*([^*\n(]{1,80}?)\s*\**\s*\((\d{4})[^)\n]{0,20}\)/gmu)) {
    const title = hit[1]!.replace(/[«»"„”“]/g, '').trim();
    if (title && !films.some((film) => film.title.toLowerCase() === title.toLowerCase())) films.push({ title, year: hit[2]! });
    if (films.length >= 5) break;
  }
  return films;
}

/** Public encyclopedia lookup for a film's poster; Cyrillic titles use the Russian edition. */
export function aiPosterLookup(film: AiFilm): string {
  const site = /[\u0400-\u04ff]/.test(film.title) ? 'ru' : 'en';
  const query = new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `${film.title} ${film.year} ${site === 'ru' ? 'фильм' : 'film'}`, gsrlimit: '4', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '400', pilicense: 'any', format: 'json', origin: '*' });
  return `https://${site}.wikipedia.org/w/api.php?${query}`;
}

/** Poster address from a lookup answer: the best-ranked upright picture, else the best-ranked one; only from the encyclopedia's own image host. */
export function aiPoster(answer: unknown): string | null {
  const pages = (answer as { query?: { pages?: Record<string, unknown> } } | null)?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;
  const found: { rank: number; upright: boolean; source: string }[] = [];
  for (const raw of Object.values(pages)) {
    const page = raw as { index?: unknown; thumbnail?: { source?: unknown; width?: unknown; height?: unknown } } | null;
    const source = page?.thumbnail?.source;
    if (typeof source !== 'string') continue;
    let url: URL;
    try { url = new URL(source); } catch { continue; }
    if (url.protocol !== 'https:' || url.hostname !== 'upload.wikimedia.org' || url.username || url.password) continue;
    found.push({ rank: typeof page?.index === 'number' ? page.index : 99, upright: Number(page?.thumbnail?.height) > Number(page?.thumbnail?.width), source: url.toString() });
  }
  found.sort((a, b) => Number(b.upright) - Number(a.upright) || a.rank - b.rank);
  return found[0]?.source ?? null;
}

/** Thank-you shown when the player likes an answer; picked by the answer so it stays the same after reopening the chat. */
const AI_THANKS: [string, string][] = [
  ['Mulțumesc! ❤️ Mă bucur că te-am ajutat.', 'Спасибо! ❤️ Рад, что помог.'],
  ['Mersi mult! 🙏 Sunt aici oricând ai nevoie.', 'Большое спасибо! 🙏 Я рядом, когда понадоблюсь.'],
  ['Îți mulțumesc pentru apreciere! 💜 Hai să continuăm.', 'Спасибо за оценку! 💜 Давай продолжим.'],
  ['Mulțumesc, contează mult pentru mine! 😊', 'Спасибо, для меня это важно! 😊'],
];
export function aiThanks(id: string, ru: boolean): string {
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
  return (AI_THANKS[sum % AI_THANKS.length] ?? AI_THANKS[0]!)[ru ? 1 : 0];
}
