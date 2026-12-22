import { sameBook, type AiBook, type BookInfo, type BookTrack } from './ex-books';

/**
 * Looks one book up in the open catalogues: Open Library for the cover and the facts, Project
 * Gutenberg for a text that is free to read whole, LibriVox for a free recording. Only these
 * fixed hosts are ever asked, and a source that does not answer simply leaves its part empty.
 */
const AGENT = { 'user-agent': 'EXGAME-EXAI/1.0 (https://exgame.app; eugenpopa555@gmail.com)', accept: 'application/json, application/atom+xml, text/plain' };
async function ask(url: string): Promise<Response | null> {
  try { const reply = await fetch(url, { headers: AGENT, redirect: 'follow' }); return reply.ok ? reply : null; } catch { return null; }
}
const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null);
const unescape = (value: string) => value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");

async function openLibrary(book: AiBook) {
  const query = new URLSearchParams({ title: book.title, limit: '5', fields: 'key,title,author_name,first_publish_year,cover_i,number_of_pages_median,id_project_gutenberg' });
  if (book.author) query.set('author', book.author);
  const reply = await ask(`https://openlibrary.org/search.json?${query}`);
  if (!reply) return null;
  const docs = ((await reply.json().catch(() => null)) as { docs?: Record<string, unknown>[] } | null)?.docs ?? [];
  const doc = docs.find((row) => typeof row['title'] === 'string' && sameBook(book, row['title'], Array.isArray(row['author_name']) ? row['author_name'].join(' ') : ''));
  if (!doc) return null;
  const key = typeof doc['key'] === 'string' && /^\/works\/OL\d+W$/.test(doc['key']) ? doc['key'] : null;
  let description: string | null = null;
  if (key) {
    const work = (await (await ask(`https://openlibrary.org${key}.json`))?.json().catch(() => null)) as { description?: unknown } | null;
    const found = work?.description;
    description = text(typeof found === 'object' && found ? (found as { value?: unknown }).value : found, 900);
    if (description) description = description.split(/\n-{3,}|\[\d+\]:|\(\[source\]/)[0]!.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#]+/g, '').trim();
  }
  const ids = Array.isArray(doc['id_project_gutenberg']) ? doc['id_project_gutenberg'] : [];
  const gutenberg = Number(ids[0]);
  return {
    title: text(doc['title'], 160), author: Array.isArray(doc['author_name']) ? text(doc['author_name'][0], 100) : null,
    year: typeof doc['first_publish_year'] === 'number' ? doc['first_publish_year'] : null,
    pages: typeof doc['number_of_pages_median'] === 'number' ? doc['number_of_pages_median'] : null,
    cover: typeof doc['cover_i'] === 'number' ? `https://covers.openlibrary.org/b/id/${doc['cover_i']}-L.jpg` : null,
    source: key ? `https://openlibrary.org${key}` : null, description,
    gutenberg: Number.isInteger(gutenberg) && gutenberg > 0 ? gutenberg : null,
  };
}

/** Project Gutenberg's own catalogue feed for reading apps. */
async function gutenberg(book: AiBook): Promise<number | null> {
  const family = book.author.trim().split(/\s+/).at(-1) ?? '';
  const reply = await ask(`https://www.gutenberg.org/ebooks/search.opds/?query=${encodeURIComponent(`${book.title} ${family}`.trim())}`);
  if (!reply) return null;
  const feed = await reply.text();
  for (const entry of feed.split('<entry>').slice(1, 12)) {
    const id = /<id>https?:\/\/www\.gutenberg\.org\/ebooks\/(\d+)\.opds<\/id>/.exec(entry)?.[1];
    const title = /<title>([^<]*)<\/title>/.exec(entry)?.[1];
    const author = /<content type="text">([^<]*)<\/content>/.exec(entry)?.[1] ?? '';
    if (id && title && sameBook(book, unescape(title), unescape(author))) return Number(id);
  }
  return null;
}

async function librivox(book: AiBook): Promise<{ audio: BookInfo['audio']; gutenberg: number | null; description: string | null } | null> {
  const reply = await ask(`https://librivox.org/api/feed/audiobooks/?title=${encodeURIComponent(`^${book.title}`)}&format=json&extended=1&limit=5`);
  if (!reply) return null;
  const rows = ((await reply.json().catch(() => null)) as { books?: Record<string, unknown>[] } | null)?.books;
  if (!Array.isArray(rows)) return null;
  for (const row of rows) {
    const authors = Array.isArray(row['authors']) ? row['authors'].map((a) => (a && typeof a === 'object' ? `${String((a as Record<string, unknown>)['first_name'] ?? '')} ${String((a as Record<string, unknown>)['last_name'] ?? '')}` : '')).join(' ') : '';
    if (typeof row['title'] !== 'string' || !sameBook(book, row['title'], authors)) continue;
    const tracks: BookTrack[] = [];
    for (const section of Array.isArray(row['sections']) ? row['sections'].slice(0, 200) : []) {
      const part = section && typeof section === 'object' ? (section as Record<string, unknown>) : {};
      const url = typeof part['listen_url'] === 'string' ? part['listen_url'].replace(/^http:/, 'https:') : '';
      // Recordings are played only from the Internet Archive, where LibriVox keeps them.
      if (/^https:\/\/(?:www\.)?archive\.org\/download\/[\w.%/-]+\.mp3$/i.test(url)) tracks.push({ title: text(part['title'], 120) ?? `${tracks.length + 1}`, url, seconds: Number(part['playtime']) || 0 });
    }
    const page = typeof row['url_librivox'] === 'string' && /^https:\/\/librivox\.org\//.test(row['url_librivox']) ? row['url_librivox'] : 'https://librivox.org';
    const etext = typeof row['url_text_source'] === 'string' ? /gutenberg\.org\/(?:etext|ebooks)\/(\d+)/.exec(row['url_text_source'])?.[1] : undefined;
    const about = text(typeof row['description'] === 'string' ? unescape(row['description'].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')) : null, 900);
    return { audio: tracks.length ? { page, tracks } : null, gutenberg: etext ? Number(etext) : null, description: about };
  }
  return null;
}

export async function findBook(book: AiBook): Promise<BookInfo | null> {
  const [library, free, spoken] = await Promise.all([openLibrary(book), gutenberg(book), librivox(book)]);
  const id = free ?? library?.gutenberg ?? spoken?.gutenberg ?? null;
  if (!library && !id && !spoken?.audio) return null;
  return {
    title: library?.title ?? book.title, author: library?.author ?? book.author, year: library?.year ?? null, pages: library?.pages ?? null,
    description: library?.description ?? spoken?.description ?? null,
    cover: library?.cover ?? (id ? `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg` : null),
    source: library?.source ?? null, gutenberg: id, audio: spoken?.audio ?? null,
  };
}

const TEXT_MAX = 6_000_000;
/** The whole text of a free book, straight from Project Gutenberg, passed through without being held in memory. */
export async function bookText(id: number): Promise<Response> {
  const reply = await ask(`https://www.gutenberg.org/ebooks/${id}.txt.utf-8`);
  if (!reply?.body) return new Response('Not found', { status: 404 });
  if (Number(reply.headers.get('content-length') ?? '0') > TEXT_MAX) return new Response('Too large', { status: 413 });
  return new Response(reply.body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'private, max-age=604800' } });
}
