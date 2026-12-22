/** Books inside EX AI answers: what the answer names, what the lawful sources returned, and the reader's text model. */

/** A book an answer recommends, read from its "📖 **Title** — Author" lines. */
export type AiBook = { title: string; author: string };
export function aiBooks(body: string): AiBook[] {
  const books: AiBook[] = [];
  for (const hit of body.matchAll(/^[ \t>*-]*📖\s*\*\*(.{1,120}?)\*\*\s*(?:[—–-]\s*(.{1,80}))?$/gmu)) {
    const title = hit[1]!.trim();
    const author = (hit[2] ?? '').replace(/[*_`[\]()]/g, '').trim();
    if (title && !books.some((book) => book.title.toLowerCase() === title.toLowerCase())) books.push({ title, author });
    if (books.length >= 4) break;
  }
  return books;
}

export type BookTrack = { title: string; url: string; seconds: number };
/** What the open catalogues know about one book. `gutenberg` is set only when the whole text is free to read. */
export type BookInfo = {
  title: string; author: string; year: number | null; pages: number | null; description: string | null;
  cover: string | null; source: string | null; gutenberg: number | null;
  audio: { page: string; tracks: BookTrack[] } | null;
};

const words = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
const SMALL = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'de', 'la', 'le', 'les', 'el', 'und', 'der', 'die', 'das', 'și', 'si', 'in', 'to', 'и', 'в']);
/** True when a catalogue entry is the asked book: every main word of the asked title is in it and, when an author is known, the family name too. */
export function sameBook(asked: AiBook, foundTitle: string, foundAuthor: string): boolean {
  const want = words(asked.title).filter((word) => !SMALL.has(word));
  const have = new Set(words(foundTitle));
  if (!want.length || !want.every((word) => have.has(word))) return false;
  const family = words(asked.author).at(-1);
  if (!family || !foundAuthor.trim()) return true;
  return words(foundAuthor).includes(family);
}

export type BookChapter = { title: string; paras: string[] };
const START = /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i;
const END = /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i;
const HEADING = /^(?:(?:chapter|chapitre|kapitel|cap[ií]tulo|capitolul|capitolo|book|part|partea|letter|act|scene|volume|stave|canto|глава|часть|книга|том)\b.{0,70}|[IVXLC]{1,7}\.?(?:\s+.{0,60})?|\d{1,3}\.?)$/iu;
const CHUNK = 60;

/** Turns a Project Gutenberg plain-text file into chapters of paragraphs, without the licence wrapper around the book. */
export function bookChapters(raw: string): BookChapter[] {
  let text = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const start = START.exec(text);
  if (start) text = text.slice(start.index + start[0].length);
  const end = END.exec(text);
  if (end) text = text.slice(0, end.index);
  const blocks = text.split(/\n{2,}/).map((block) => block.replace(/\s*\n\s*/g, ' ').replace(/_/g, '').trim()).filter(Boolean);
  const chapters: BookChapter[] = [];
  let current: BookChapter = { title: '', paras: [] };
  const seen = new Set<string>();
  for (const block of blocks) {
    if (block.length <= 80 && HEADING.test(block) && !/[,;]$/.test(block)) {
      // A contents list repeats the headings before the book starts: the last run of each heading wins.
      if (current.paras.length || current.title) chapters.push(current);
      current = { title: block, paras: [] };
      seen.add(block.toLowerCase());
    } else current.paras.push(block);
  }
  if (current.paras.length || current.title) chapters.push(current);
  const real = chapters.filter((chapter) => chapter.paras.length);
  const out: BookChapter[] = [];
  for (const chapter of real.length ? real : [{ title: '', paras: blocks }]) {
    if (chapter.paras.length <= CHUNK * 2) { out.push(chapter); continue; }
    // Very long stretches are cut so one screen never lays out a whole novel.
    for (let at = 0; at < chapter.paras.length; at += CHUNK) out.push({ title: at ? `${chapter.title || '…'} · ${at / CHUNK + 1}` : chapter.title, paras: chapter.paras.slice(at, at + CHUNK) });
  }
  return out;
}

export type BookHit = { chapter: number; para: number; snippet: string };
export function searchBook(chapters: BookChapter[], query: string, limit = 40): BookHit[] {
  const needle = query.trim().toLowerCase();
  const hits: BookHit[] = [];
  if (needle.length < 2) return hits;
  for (let c = 0; c < chapters.length && hits.length < limit; c++) {
    const paras = chapters[c]!.paras;
    for (let p = 0; p < paras.length && hits.length < limit; p++) {
      const at = paras[p]!.toLowerCase().indexOf(needle);
      if (at < 0) continue;
      const from = Math.max(0, at - 40);
      hits.push({ chapter: c, para: p, snippet: `${from ? '…' : ''}${paras[p]!.slice(from, at + needle.length + 60)}…` });
    }
  }
  return hits;
}

export const BOOK_MARKS_MAX = 60;
export const BOOK_NOTE_MAX = 600;
export const BOOK_ASK_MAX = 1500;
export type BookMark = { chapter: number; para: number; label: string };
export type BookNote = { chapter: number; para: number; quote: string; text: string };
export type BookState = { chapter: number; para: number; marks: BookMark[]; notes: BookNote[] };
const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 100000 ? value : null);
const short = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max) : '');

/** Reads a reading place with its bookmarks and notes from anything; damaged entries are dropped. */
export function bookState(raw: unknown): BookState {
  const from = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = (value: unknown) => (Array.isArray(value) ? value.slice(0, BOOK_MARKS_MAX) : []);
  const marks: BookMark[] = [], notes: BookNote[] = [];
  for (const item of list(from['marks'])) {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const chapter = whole(row['chapter']), para = whole(row['para']);
    if (chapter !== null && para !== null && !marks.some((mark) => mark.chapter === chapter && mark.para === para)) marks.push({ chapter, para, label: short(row['label'], 90) });
  }
  for (const item of list(from['notes'])) {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const chapter = whole(row['chapter']), para = whole(row['para']), text = short(row['text'], BOOK_NOTE_MAX);
    if (chapter !== null && para !== null && text) notes.push({ chapter, para, quote: short(row['quote'], 200), text });
  }
  return { chapter: whole(from['chapter']) ?? 0, para: whole(from['para']) ?? 0, marks, notes };
}

/** The speaking voice language for a book's text, guessed from its letters. */
export function bookVoiceLang(sample: string): string {
  if (/[\u0400-\u04ff]{3}/.test(sample)) return 'ru-RU';
  if (/[ățș]/i.test(sample)) return 'ro-RO';
  if (/[ñ¿¡]/i.test(sample)) return 'es-ES';
  if (/[ß]|\b(?:und|nicht|der|die)\b/i.test(sample) && /[äöü]/i.test(sample)) return 'de-DE';
  if (/\b(?:les|des|est|une|dans)\b/i.test(sample) && /[éèàç]/i.test(sample)) return 'fr-FR';
  return 'en-US';
}

export const clock = (seconds: number) => { const s = Math.max(0, Math.floor(seconds)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
